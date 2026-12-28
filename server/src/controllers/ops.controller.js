import {
  getQueueStats,
  isRabbitMQReady,
  replayDeadLetterMessages,
} from "../config/rabbitmq.js";
import Review from "../models/review.model.js";
import { emitReviewEvent } from "../config/socket.js";
import crypto from "crypto";

export const getQueues = async (req, res) => {
  if (!isRabbitMQReady()) {
    return res.status(503).json({
      status: false,
      message: "RabbitMQ is not connected",
    });
  }
  try {
    const stats = await getQueueStats();
    return res.status(200).json({ status: true, queues: stats });
  } catch (error) {
    return res.status(500).json({ status: false, message: error.message });
  }
};

export const replayDLQ = async (req, res) => {
  if (!isRabbitMQReady()) {
    return res.status(503).json({
      status: false,
      message: "RabbitMQ is not connected",
    });
  }
  try {
    const limit = Math.min(Math.max(Number(req.body?.limit || 20), 1), 100);
    const replayed = await replayDeadLetterMessages(limit);
    return res.status(200).json({
      status: true,
      replayedCount: replayed.length,
      replayed,
    });
  } catch (error) {
    return res.status(500).json({ status: false, message: error.message });
  }
};

export const getFailedReviews = async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit || 25), 1), 100);
    const reviews = await Review.find({ status: "failed" })
      .select("userId language type errorReason retryCount correlationId updatedAt")
      .sort({ updatedAt: -1 })
      .limit(limit)
      .lean();
    return res.status(200).json({ status: true, count: reviews.length, reviews });
  } catch (error) {
    return res.status(500).json({ status: false, message: error.message });
  }
};

// Authenticated worker-to-API fallback endpoint used only when Redis Pub/Sub is unavailable
export const publishInternalEvent = (req, res) => {
  const configuredSecret = process.env.INTERNAL_EVENT_SECRET;
  const providedSecret = req.headers["x-internal-secret"];

  if (!configuredSecret || typeof providedSecret !== "string") {
    return res.status(401).json({ status: false, message: "Unauthorized" });
  }

  const a = Buffer.from(configuredSecret, "utf8");
  const b = Buffer.from(providedSecret, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ status: false, message: "Unauthorized" });
  }

  emitReviewEvent(req.body);
  return res.status(202).json({ status: true });
};
