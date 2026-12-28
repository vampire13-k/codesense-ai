import amqp from "amqplib";
import crypto from "crypto";
import logger from "../utils/logger.js";

export const REVIEW_EXCHANGE = "codesense.review.exchange";
export const REVIEW_QUEUE = "review_queue";
export const REVIEW_ROUTING_KEY = "review.submit";

export const RETRY_EXCHANGE = "codesense.retry.exchange";
export const RETRY_QUEUE = "review_retry_queue";
export const RETRY_ROUTING_KEY = "review.retry";

export const DLX_EXCHANGE = "codesense.dlx";
export const DLQ_QUEUE = "review_dlq";
export const DLQ_ROUTING_KEY = "review.dead";

export const MAX_RETRY_ATTEMPTS = Number(process.env.MAX_RETRY_ATTEMPTS || 3);
export const BASE_RETRY_DELAY_MS = Number(process.env.BASE_RETRY_DELAY_MS || 2000);

let connection = null;
let channel = null;
let isShuttingDown = false;
let reconnectTimer = null;

export default REVIEW_QUEUE;

const assertTopology = async (ch) => {
  await ch.assertExchange(DLX_EXCHANGE, "direct", { durable: true });
  await ch.assertQueue(DLQ_QUEUE, { durable: true });
  await ch.bindQueue(DLQ_QUEUE, DLX_EXCHANGE, DLQ_ROUTING_KEY);

  await ch.assertExchange(REVIEW_EXCHANGE, "direct", { durable: true });
  await ch.assertQueue(REVIEW_QUEUE, {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": DLX_EXCHANGE,
      "x-dead-letter-routing-key": DLQ_ROUTING_KEY,
    },
  });
  await ch.bindQueue(REVIEW_QUEUE, REVIEW_EXCHANGE, REVIEW_ROUTING_KEY);

  await ch.assertExchange(RETRY_EXCHANGE, "direct", { durable: true });
  await ch.assertQueue(RETRY_QUEUE, {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": REVIEW_EXCHANGE,
      "x-dead-letter-routing-key": REVIEW_ROUTING_KEY,
    },
  });
  await ch.bindQueue(RETRY_QUEUE, RETRY_EXCHANGE, RETRY_ROUTING_KEY);
};

const scheduleReconnect = () => {
  if (isShuttingDown || reconnectTimer) return;
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try {
      await connectRabbitMQ();
    } catch (error) {
      logger.warn("RabbitMQ reconnect failed; will retry", { error: error.message });
      scheduleReconnect();
    }
  }, 5000);
};

export const connectRabbitMQ = async () => {
  const url = process.env.RABBITMQ_URL;
  if (!url) {
    logger.warn("RABBITMQ_URL not configured; queue operations unavailable");
    return null;
  }

  try {
    connection = await amqp.connect(url);
    connection.on("error", (err) => {
      logger.error("RabbitMQ connection error", { error: err.message });
    });
    connection.on("close", () => {
      channel = null;
      connection = null;
      if (!isShuttingDown) {
        logger.warn("RabbitMQ connection closed; scheduling reconnect");
        scheduleReconnect();
      }
    });

    channel = await connection.createConfirmChannel();
    await assertTopology(channel);
    logger.info("RabbitMQ connected with DLX and retry topology", {
      queue: REVIEW_QUEUE,
      retryQueue: RETRY_QUEUE,
      dlq: DLQ_QUEUE,
    });
    return channel;
  } catch (error) {
    logger.error("RabbitMQ connection failed", { error: error.message });
    if (process.env.NODE_ENV === "production") {
      scheduleReconnect();
    }
    throw error;
  }
};

export const getChannel = () => {
  if (!channel) throw new Error("RabbitMQ not connected yet");
  return channel;
};

export const isRabbitMQReady = () => Boolean(channel && connection);

export const publishReviewJob = async ({ reviewId, correlationId, attempt = 1 }) => {
  const ch = getChannel();
  const payload = {
    reviewId: reviewId.toString(),
    correlationId: correlationId || crypto.randomUUID(),
    attempt,
    enqueuedAt: new Date().toISOString(),
  };

  const published = ch.publish(
    REVIEW_EXCHANGE,
    REVIEW_ROUTING_KEY,
    Buffer.from(JSON.stringify(payload)),
    {
      persistent: true,
      contentType: "application/json",
      correlationId: payload.correlationId,
      messageId: crypto.randomUUID(),
      headers: {
        "x-attempt": attempt,
      },
    },
  );

  if (!published) {
    await new Promise((resolve) => ch.once("drain", resolve));
  }
  await ch.waitForConfirms();
  return payload;
};

export const scheduleRetry = async (payload, nextAttempt) => {
  const ch = getChannel();
  const delayMs = BASE_RETRY_DELAY_MS * Math.pow(2, Math.max(0, nextAttempt - 2));
  const retryPayload = {
    ...payload,
    attempt: nextAttempt,
    retriedAt: new Date().toISOString(),
  };

  ch.publish(
    RETRY_EXCHANGE,
    RETRY_ROUTING_KEY,
    Buffer.from(JSON.stringify(retryPayload)),
    {
      persistent: true,
      contentType: "application/json",
      expiration: String(delayMs),
      correlationId: payload.correlationId,
      headers: {
        "x-attempt": nextAttempt,
        "x-delay-ms": delayMs,
      },
    },
  );
  await ch.waitForConfirms();
  return delayMs;
};

export const publishToDLQ = async (payload, reason) => {
  const ch = getChannel();
  const deadPayload = {
    ...payload,
    reason,
    deadLetteredAt: new Date().toISOString(),
  };
  ch.publish(
    DLX_EXCHANGE,
    DLQ_ROUTING_KEY,
    Buffer.from(JSON.stringify(deadPayload)),
    {
      persistent: true,
      contentType: "application/json",
      correlationId: payload.correlationId,
      headers: {
        "x-death-reason": reason,
      },
    },
  );
  await ch.waitForConfirms();
};

export const getQueueStats = async () => {
  if (!channel) return null;
  const [main, retry, dlq] = await Promise.all([
    channel.checkQueue(REVIEW_QUEUE),
    channel.checkQueue(RETRY_QUEUE),
    channel.checkQueue(DLQ_QUEUE),
  ]);
  return {
    reviewQueue: { messages: main.messageCount, consumers: main.consumerCount },
    retryQueue: { messages: retry.messageCount, consumers: retry.consumerCount },
    deadLetterQueue: { messages: dlq.messageCount, consumers: dlq.consumerCount },
  };
};

export const replayDeadLetterMessages = async (maxMessages = 20) => {
  const ch = getChannel();
  const replayed = [];

  for (let i = 0; i < maxMessages; i += 1) {
    const msg = await ch.get(DLQ_QUEUE, { noAck: false });
    if (!msg) break;

    try {
      const parsed = JSON.parse(msg.content.toString());
      await publishReviewJob({
        reviewId: parsed.reviewId,
        correlationId: parsed.correlationId,
        attempt: 1,
      });
      ch.ack(msg);
      replayed.push({
        reviewId: parsed.reviewId,
        correlationId: parsed.correlationId,
      });
    } catch (error) {
      ch.nack(msg, false, true);
      throw error;
    }
  }

  return replayed;
};

export const closeRabbitMQ = async () => {
  isShuttingDown = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  try {
    if (channel) {
      await channel.close();
      channel = null;
    }
    if (connection) {
      await connection.close();
      connection = null;
    }
    logger.info("RabbitMQ disconnected");
  } catch (error) {
    logger.warn("Error closing RabbitMQ connection", { error: error.message });
  }
};
