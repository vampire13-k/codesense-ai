import crypto from "crypto";
import { publishReviewJob } from "../config/rabbitmq.js";
import Review from "../models/review.model.js";
import {
  computeReviewHash,
  getCachedReview,
  invalidateUserCaches,
} from "./cache.service.js";
import logger from "../utils/logger.js";
import metrics from "../utils/metrics.js";

export const submitReview = async ({
  userId,
  code,
  language,
  type,
  prNumber,
  repoUrl,
  correlationId = crypto.randomUUID(),
}) => {
  const normalizedLanguage = language.toLowerCase();
  const contentHash = computeReviewHash({ code, language: normalizedLanguage, type });

  const cached = await getCachedReview(contentHash);
  if (cached) {
    const review = new Review({
      userId,
      code,
      language: normalizedLanguage,
      type,
      status: "completed",
      score: cached.score,
      issues: cached.issues,
      contentHash,
      correlationId,
      cacheHit: true,
      processingTimeMs: 0,
      prNumber,
      repoUrl,
    });
    await review.save();
    await invalidateUserCaches(userId);
    metrics.incCounter(
      "reviews_submitted_total",
      { type, language: normalizedLanguage, mode: "cache_hit" },
      1,
      "Total review submissions",
    );
    logger.info("Review served from Redis content cache", {
      reviewId: review._id.toString(),
      correlationId,
      contentHash,
    });
    return {
      reviewId: review._id,
      cacheHit: true,
      status: "completed",
      score: cached.score,
      issues: cached.issues,
      correlationId,
    };
  }

  const review = new Review({
    userId,
    code,
    language: normalizedLanguage,
    type,
    status: "pending",
    contentHash,
    correlationId,
    cacheHit: false,
    prNumber,
    repoUrl,
  });
  await review.save();

  try {
    await publishReviewJob({
      reviewId: review._id,
      correlationId,
      attempt: 1,
    });
    metrics.incCounter(
      "reviews_submitted_total",
      { type, language: normalizedLanguage, mode: "queued" },
      1,
      "Total review submissions",
    );
    logger.info("Review enqueued to RabbitMQ", {
      reviewId: review._id.toString(),
      correlationId,
      type,
      language: normalizedLanguage,
    });
  } catch (queueError) {
    await Review.findByIdAndUpdate(review._id, {
      $set: { status: "failed", errorReason: `Queue dispatch failed: ${queueError.message}` },
    });
    metrics.incCounter(
      "reviews_enqueue_failed_total",
      { type },
      1,
      "Total review enqueue failures",
    );
    throw queueError;
  }

  return {
    reviewId: review._id,
    cacheHit: false,
    status: "pending",
    correlationId,
  };
};
