import Redis from "ioredis";
import logger from "../utils/logger.js";

let client = null;
let pubClient = null;
let subClient = null;
let ready = false;

const buildRedisOptions = (overrides = {}) => ({
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: true,
  retryStrategy(times) {
    if (times > 10) {
      logger.warn("Redis retry threshold exceeded; continuing in degraded mode", {
        attempt: times,
      });
      return Math.min(times * 1000, 15000);
    }
    return Math.min(times * 250, 3000);
  },
  ...overrides,
});

const attachListeners = (instance, label) => {
  instance.on("ready", () => {
    if (label === "primary") ready = true;
    logger.info("Redis connection ready", { role: label });
  });
  instance.on("error", (err) => {
    if (label === "primary") ready = false;
    logger.warn("Redis connection error", { role: label, error: err.message });
  });
  instance.on("close", () => {
    if (label === "primary") ready = false;
    logger.warn("Redis connection closed", { role: label });
  });
};

export const connectRedis = async () => {
  const url = process.env.REDIS_URL;
  if (!url) {
    logger.warn("REDIS_URL not configured; running without Redis (degraded mode)");
    return null;
  }

  if (client) return client;

  client = new Redis(url, buildRedisOptions());
  attachListeners(client, "primary");

  try {
    await client.connect();
    return client;
  } catch (error) {
    ready = false;
    logger.warn("Initial Redis connection failed; continuing with fallback mode", {
      error: error.message,
    });
    return client;
  }
};

export const createRedisDuplicate = async (role = "pubsub") => {
  const url = process.env.REDIS_URL;
  if (!url) return null;

  const dup = new Redis(url, buildRedisOptions({ maxRetriesPerRequest: null }));
  attachListeners(dup, role);
  try {
    await dup.connect();
    return dup;
  } catch (error) {
    logger.warn("Redis duplicate client failed to connect", {
      role,
      error: error.message,
    });
    return null;
  }
};

export const getPubClient = async () => {
  if (!pubClient) {
    pubClient = await createRedisDuplicate("publisher");
  }
  return pubClient;
};

export const getSubClient = async () => {
  if (!subClient) {
    subClient = await createRedisDuplicate("subscriber");
  }
  return subClient;
};

export const getRedis = () => (client && ready ? client : null);

export const getRawRedis = () => client;

export const isRedisReady = () => Boolean(client && ready);

export const disconnectRedis = async () => {
  const clients = [
    ["primary", client],
    ["publisher", pubClient],
    ["subscriber", subClient],
  ];
  for (const [role, instance] of clients) {
    if (instance) {
      try {
        await instance.quit();
        logger.info("Redis disconnected", { role });
      } catch {
        instance.disconnect();
      }
    }
  }
  client = null;
  pubClient = null;
  subClient = null;
  ready = false;
};

export const REVIEW_EVENTS_CHANNEL = "codesense:events:review";
