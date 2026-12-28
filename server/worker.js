import dotenv from "dotenv";
dotenv.config();

process.env.SERVICE_NAME = process.env.SERVICE_NAME || "codesense-worker";

import axios from "axios";
import Groq from "groq-sdk";
import connectDB, { disconnectDB } from "./src/config/db.js";
import {
  connectRedis,
  disconnectRedis,
  getPubClient,
  REVIEW_EVENTS_CHANNEL,
} from "./src/config/redis.js";
import REVIEW_QUEUE, {
  connectRabbitMQ,
  closeRabbitMQ,
  getChannel,
  scheduleRetry,
  publishToDLQ,
  MAX_RETRY_ATTEMPTS,
} from "./src/config/rabbitmq.js";
import reviewModel from "./src/models/review.model.js";
import {
  setCachedReview,
  invalidateUserCaches,
} from "./src/services/cache.service.js";
import CircuitBreaker from "./src/utils/circuitBreaker.js";
import logger from "./src/utils/logger.js";
import metrics from "./src/utils/metrics.js";

const WORKER_CONCURRENCY = Math.max(1, Number(process.env.WORKER_CONCURRENCY || 2));
const LLM_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 45000);
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
const SOCKET_SERVER_URL = process.env.SOCKET_SERVER_URL || "http://localhost:3000";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "mock_groq_key_for_tests" });

const llmBreaker = new CircuitBreaker({
  name: "groq-review-worker",
  failureThreshold: Number(process.env.LLM_BREAKER_THRESHOLD || 5),
  resetTimeoutMs: Number(process.env.LLM_BREAKER_RESET_MS || 30000),
  onStateChange: ({ name, from, to }) => {
    logger.warn("Worker circuit breaker state changed", { breaker: name, from, to });
    metrics.setGauge("circuit_breaker_state", to === "OPEN" ? 1 : 0, { breaker: name });
  },
});

let consumerTag = null;
let inFlightJobs = 0;
let shuttingDown = false;

export const parseJSONResponse = (rawText) => {
  const cleaned = String(rawText || "").replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    throw new Error("Could not parse LLM output as valid JSON");
  }
};

const withTimeout = (promise, ms, label) => {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
};

const emitReviewOutcome = async (event) => {
  const pub = await getPubClient();
  if (pub) {
    try {
      await pub.publish(REVIEW_EVENTS_CHANNEL, JSON.stringify(event));
      return;
    } catch (error) {
      logger.warn("Redis event publish failed; falling back to internal HTTP", {
        error: error.message,
      });
    }
  }

  const secret = process.env.INTERNAL_EVENT_SECRET;
  if (!secret) {
    logger.warn("INTERNAL_EVENT_SECRET not set; skipping HTTP event fallback", {
      reviewId: event.reviewId,
    });
    return;
  }

  try {
    await axios.post(`${SOCKET_SERVER_URL}/api/ops/internal/review-event`, event, {
      headers: { "x-internal-secret": secret },
      timeout: 5000,
    });
  } catch (error) {
    logger.warn("Internal HTTP event delivery failed", {
      reviewId: event.reviewId,
      error: error.message,
    });
  }
};

const processMessage = async (channel, message) => {
  const startedAt = Date.now();
  let parsed = null;
  let reviewId = null;
  let correlationId = null;
  let attempt = 1;

  try {
    parsed = JSON.parse(message.content.toString());
    reviewId = parsed.reviewId;
    correlationId = parsed.correlationId;
    attempt = Number(parsed.attempt || 1);

    const jobLog = logger.child({ reviewId, correlationId, attempt });

    const review = await reviewModel.findByIdAndUpdate(
      reviewId,
      { $set: { status: "processing", retryCount: attempt - 1 } },
      { new: true },
    );

    if (!review) {
      jobLog.warn("Review document missing; acknowledging orphan message");
      channel.ack(message);
      return;
    }

    const prompt = `You are an expert code reviewer. Review the following ${review.language} code and identify all issues.

Code to review:
\`\`\`${review.language}
${review.code}
\`\`\`

Rules:
- Never criticize without explaining why
- Only report issues likely to improve the code
- Prioritize: Bugs > Security > Performance > Readability > Style

Respond ONLY with valid JSON, no markdown backticks, no explanation:
{
  "score": <number 0-100>,
  "issues": [
    {
      "line": <number>,
      "severity": <"critical" | "warning" | "suggestion">,
      "category": <string>,
      "message": <string>,
      "explanation": <string>,
      "suggestion": <string>
    }
  ]
}`;

    const response = await llmBreaker.execute(() =>
      withTimeout(
        groq.chat.completions.create({
          model: GROQ_MODEL,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.1,
        }),
        LLM_TIMEOUT_MS,
        "Groq LLM review",
      ),
    );

    const raw = response.choices[0]?.message?.content || "";
    const result = parseJSONResponse(raw);
    const score = typeof result.score === "number" ? Math.max(0, Math.min(100, result.score)) : 70;
    const issues = Array.isArray(result.issues) ? result.issues : [];
    const processingTimeMs = Date.now() - startedAt;

    await reviewModel.findByIdAndUpdate(reviewId, {
      $set: {
        score,
        issues,
        status: "completed",
        processingTimeMs,
        retryCount: attempt - 1,
        errorReason: null,
      },
    });

    if (review.contentHash) {
      await setCachedReview(review.contentHash, { score, issues });
    }
    await invalidateUserCaches(review.userId.toString());

    metrics.incCounter("worker_jobs_total", { status: "completed" }, 1, "Processed worker jobs");
    metrics.observeHistogram(
      "worker_job_duration_seconds",
      processingTimeMs / 1000,
      { status: "completed" },
      undefined,
      "Worker job execution duration in seconds",
    );

    jobLog.info("Review completed", { score, issuesCount: issues.length, processingTimeMs });

    channel.ack(message);
    await emitReviewOutcome({
      userId: review.userId.toString(),
      reviewId: reviewId.toString(),
      status: "completed",
      score,
      issues,
      cacheHit: false,
      processingTimeMs,
    });
  } catch (error) {
    const processingTimeMs = Date.now() - startedAt;
    logger.error("Worker job failed", {
      reviewId,
      correlationId,
      attempt,
      maxAttempts: MAX_RETRY_ATTEMPTS,
      error: error.message,
    });

    if (!parsed || !reviewId) {
      // Unparseable poison message goes directly to DLQ
      try {
        await publishToDLQ({ raw: message.content.toString() }, error.message);
      } catch {
        // Fallback: reject without requeue so broker DLX captures it
        channel.nack(message, false, false);
        return;
      }
      channel.ack(message);
      metrics.incCounter("worker_jobs_total", { status: "dlq" }, 1, "Processed worker jobs");
      return;
    }

    if (attempt < MAX_RETRY_ATTEMPTS) {
      try {
        const delayMs = await scheduleRetry(parsed, attempt + 1);
        await reviewModel.findByIdAndUpdate(reviewId, {
          $set: { status: "pending", retryCount: attempt, errorReason: error.message },
        });
        channel.ack(message);
        metrics.incCounter("worker_jobs_total", { status: "retried" }, 1, "Processed worker jobs");
        logger.warn("Scheduled review retry", { reviewId, correlationId, nextAttempt: attempt + 1, delayMs });
        return;
      } catch (retryError) {
        logger.error("Failed to schedule retry; escalating to DLQ", {
          reviewId,
          error: retryError.message,
        });
      }
    }

    try {
      await publishToDLQ(parsed, error.message);
    } catch (dlqError) {
      logger.error("Failed to publish to DLQ", { reviewId, error: dlqError.message });
    }

    const failedReview = await reviewModel.findByIdAndUpdate(
      reviewId,
      {
        $set: {
          status: "failed",
          errorReason: error.message,
          retryCount: attempt,
          processingTimeMs,
        },
      },
      { new: true },
    );

    metrics.incCounter("worker_jobs_total", { status: "dlq" }, 1, "Processed worker jobs");
    channel.ack(message);

    if (failedReview) {
      await emitReviewOutcome({
        userId: failedReview.userId.toString(),
        reviewId: reviewId.toString(),
        status: "failed",
        errorReason: error.message,
        processingTimeMs,
      });
    }
  }
};

const shutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("Worker shutdown initiated", { signal, inFlightJobs });

  try {
    const channel = getChannel();
    if (consumerTag) {
      await channel.cancel(consumerTag);
    }
  } catch {
    // Channel may already be closed
  }

  const deadline = Date.now() + 20000;
  while (inFlightJobs > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  await closeRabbitMQ();
  await disconnectRedis();
  await disconnectDB();
  logger.info("Worker shutdown complete");
  process.exit(0);
};

const start = async () => {
  await connectDB();
  await connectRedis();
  await connectRabbitMQ();

  const channel = getChannel();
  await channel.prefetch(WORKER_CONCURRENCY);

  const { consumerTag: tag } = await channel.consume(
    REVIEW_QUEUE,
    async (message) => {
      if (!message) return;
      inFlightJobs += 1;
      try {
        await processMessage(channel, message);
      } finally {
        inFlightJobs = Math.max(0, inFlightJobs - 1);
      }
    },
    { noAck: false },
  );
  consumerTag = tag;

  logger.info("Worker running and waiting for review jobs", {
    queue: REVIEW_QUEUE,
    concurrency: WORKER_CONCURRENCY,
    maxRetries: MAX_RETRY_ATTEMPTS,
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  logger.error("Worker unhandled promise rejection", { reason: String(reason) });
});

start().catch((error) => {
  logger.error("Worker startup failed", { error });
  process.exit(1);
});
