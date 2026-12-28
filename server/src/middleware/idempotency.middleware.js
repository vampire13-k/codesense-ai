import { getRedis } from "../config/redis.js";
import logger from "../utils/logger.js";

const DEFAULT_TTL_SECONDS = 24 * 60 * 60;
const LOCK_TTL_SECONDS = 30;

const fallbackStore = new Map();

const getScopedKey = (req, rawKey) => {
  const actor = req.user?.userId || req.ip || "anon";
  return `idempotency:${actor}:${req.method}:${req.originalUrl}:${rawKey}`;
};

export const idempotencyMiddleware = ({ ttlSeconds = DEFAULT_TTL_SECONDS } = {}) => {
  return async (req, res, next) => {
    const keyHeader = req.headers["idempotency-key"];
    if (!keyHeader || typeof keyHeader !== "string") {
      return next();
    }

    const trimmedKey = keyHeader.trim();
    if (trimmedKey.length === 0 || trimmedKey.length > 128) {
      return res.status(400).json({
        status: false,
        message: "Idempotency-Key must be between 1 and 128 characters",
      });
    }

    const scopedKey = getScopedKey(req, trimmedKey);
    const lockKey = `${scopedKey}:lock`;
    const redis = getRedis();

    try {
      if (redis) {
        const existing = await redis.get(scopedKey);
        if (existing) {
          const cached = JSON.parse(existing);
          res.setHeader("X-Idempotency-Replayed", "true");
          return res.status(cached.statusCode).json(cached.body);
        }

        const locked = await redis.set(lockKey, "1", "NX", "EX", LOCK_TTL_SECONDS);
        if (!locked) {
          return res.status(409).json({
            status: false,
            message: "A request with this Idempotency-Key is currently being processed",
          });
        }
      } else {
        const entry = fallbackStore.get(scopedKey);
        if (entry && entry.expiresAt > Date.now()) {
          if (entry.pending) {
            return res.status(409).json({
              status: false,
              message: "A request with this Idempotency-Key is currently being processed",
            });
          }
          res.setHeader("X-Idempotency-Replayed", "true");
          return res.status(entry.statusCode).json(entry.body);
        }
        fallbackStore.set(scopedKey, {
          pending: true,
          expiresAt: Date.now() + LOCK_TTL_SECONDS * 1000,
        });
      }
    } catch (error) {
      logger.warn("Idempotency check failed; proceeding without cache", {
        error: error.message,
      });
      return next();
    }

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      const statusCode = res.statusCode || 200;
      const shouldCache = statusCode >= 200 && statusCode < 500;

      if (redis) {
        const cleanup = shouldCache
          ? redis.set(
              scopedKey,
              JSON.stringify({ statusCode, body }),
              "EX",
              ttlSeconds,
            )
          : Promise.resolve();
        cleanup
          .then(() => redis.del(lockKey))
          .catch((err) =>
            logger.warn("Idempotency persist failed", { error: err.message }),
          );
      } else if (shouldCache) {
        fallbackStore.set(scopedKey, {
          pending: false,
          statusCode,
          body,
          expiresAt: Date.now() + ttlSeconds * 1000,
        });
      } else {
        fallbackStore.delete(scopedKey);
      }

      return originalJson(body);
    };

    res.on("close", () => {
      if (!res.writableEnded) {
        if (redis) {
          redis.del(lockKey).catch(() => {});
        } else {
          const entry = fallbackStore.get(scopedKey);
          if (entry?.pending) fallbackStore.delete(scopedKey);
        }
      }
    });

    return next();
  };
};

export const resetFallbackIdempotency = () => fallbackStore.clear();
