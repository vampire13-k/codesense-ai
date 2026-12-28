import crypto from "crypto";
import { getRedis } from "../config/redis.js";
import User from "../models/user.model.js";
import logger from "../utils/logger.js";
import metrics from "../utils/metrics.js";

const fallbackBuckets = new Map();

export const PLAN_LIMITS = {
  free: { max: 20, windowMs: 60 * 60 * 1000 },
  pro: { max: 200, windowMs: 60 * 60 * 1000 },
  team: { max: 1000, windowMs: 60 * 60 * 1000 },
};

const consumeMemoryWindow = (key, max, windowMs) => {
  const now = Date.now();
  const cutoff = now - windowMs;
  const entries = (fallbackBuckets.get(key) || []).filter((ts) => ts > cutoff);

  const allowed = entries.length < max;
  if (allowed) {
    entries.push(now);
  }
  fallbackBuckets.set(key, entries);

  const oldest = entries[0] || now;
  return {
    allowed,
    remaining: Math.max(0, max - entries.length),
    resetAtMs: oldest + windowMs,
  };
};

const consumeRedisWindow = async (redis, key, max, windowMs) => {
  const now = Date.now();
  const cutoff = now - windowMs;
  const member = `${now}:${crypto.randomUUID()}`;

  const pipeline = redis.pipeline();
  pipeline.zremrangebyscore(key, "-inf", cutoff);
  pipeline.zcard(key);
  const preResults = await pipeline.exec();
  const currentCount = Number(preResults?.[1]?.[1] ?? 0);

  if (currentCount >= max) {
    const oldest = await redis.zrange(key, 0, 0, "WITHSCORES");
    const oldestScore = oldest.length >= 2 ? Number(oldest[1]) : now;
    return {
      allowed: false,
      remaining: 0,
      resetAtMs: oldestScore + windowMs,
    };
  }

  const writePipeline = redis.pipeline();
  writePipeline.zadd(key, now, member);
  writePipeline.pexpire(key, windowMs);
  await writePipeline.exec();

  return {
    allowed: true,
    remaining: Math.max(0, max - (currentCount + 1)),
    resetAtMs: now + windowMs,
  };
};

export const createRateLimiter = ({
  name = "global",
  windowMs = 60 * 1000,
  max = 60,
  keyGenerator = (req) => req.user?.userId || req.ip || "anonymous",
  resolveLimit = null,
} = {}) => {
  return async (req, res, next) => {
    try {
      const limitConfig = resolveLimit ? await resolveLimit(req) : { max, windowMs };
      const limitMax = limitConfig.max;
      const limitWindow = limitConfig.windowMs;
      const identity = keyGenerator(req);
      const key = `ratelimit:${name}:${identity}`;

      const redis = getRedis();
      let result;
      if (redis) {
        try {
          result = await consumeRedisWindow(redis, key, limitMax, limitWindow);
        } catch (err) {
          logger.warn("Redis rate limiter fallback to memory", {
            limiter: name,
            error: err.message,
          });
          result = consumeMemoryWindow(key, limitMax, limitWindow);
        }
      } else {
        result = consumeMemoryWindow(key, limitMax, limitWindow);
      }

      const resetSeconds = Math.ceil(result.resetAtMs / 1000);
      res.setHeader("X-RateLimit-Limit", String(limitMax));
      res.setHeader("X-RateLimit-Remaining", String(result.remaining));
      res.setHeader("X-RateLimit-Reset", String(resetSeconds));

      if (!result.allowed) {
        const retryAfter = Math.max(1, Math.ceil((result.resetAtMs - Date.now()) / 1000));
        res.setHeader("Retry-After", String(retryAfter));
        metrics.incCounter(
          "rate_limit_blocked_total",
          { limiter: name },
          1,
          "Total requests rejected by rate limiter",
        );
        return res.status(429).json({
          status: false,
          message: `Rate limit exceeded. Try again in ${retryAfter}s.`,
          retryAfterSeconds: retryAfter,
        });
      }

      return next();
    } catch (error) {
      logger.warn("Rate limiter error; allowing request", {
        limiter: name,
        error: error.message,
      });
      return next();
    }
  };
};

export const authRateLimiter = createRateLimiter({
  name: "auth",
  windowMs: 15 * 60 * 1000,
  max: 40,
  keyGenerator: (req) => req.ip || "anonymous",
});

export const apiRateLimiter = createRateLimiter({
  name: "api",
  windowMs: 60 * 1000,
  max: 120,
});

export const reviewPlanRateLimiter = createRateLimiter({
  name: "review_plan",
  resolveLimit: async (req) => {
    const userId = req.user?.userId;
    if (!userId) return PLAN_LIMITS.free;
    try {
      const redis = getRedis();
      const cacheKey = `user:plan:${userId}`;
      let plan = redis ? await redis.get(cacheKey) : null;
      if (!plan) {
        const user = await User.findById(userId).select("plan").lean();
        plan = user?.plan || "free";
        if (redis) await redis.set(cacheKey, plan, "EX", 300);
      }
      return PLAN_LIMITS[plan] || PLAN_LIMITS.free;
    } catch {
      return PLAN_LIMITS.free;
    }
  },
});

export const resetFallbackRateLimits = () => fallbackBuckets.clear();
