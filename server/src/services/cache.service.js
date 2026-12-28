import crypto from "crypto";
import { getRedis } from "../config/redis.js";
import logger from "../utils/logger.js";
import metrics from "../utils/metrics.js";

const DEFAULT_REVIEW_CACHE_TTL = Number(process.env.CACHE_TTL_SECONDS || 86400);
const DEFAULT_STATS_CACHE_TTL = Number(process.env.STATS_CACHE_TTL_SECONDS || 300);
const DEFAULT_HISTORY_CACHE_TTL = Number(process.env.HISTORY_CACHE_TTL_SECONDS || 120);
const ROOM_STATE_TTL_SECONDS = Number(process.env.ROOM_STATE_TTL_SECONDS || 21600);

export const computeReviewHash = ({ code, language, type }) => {
  const normalizedCode = String(code).replace(/\r\n/g, "\n").trim();
  const normalizedLang = String(language).toLowerCase().trim();
  const normalizedType = String(type).toLowerCase().trim();
  return crypto
    .createHash("sha256")
    .update(`${normalizedLang}:${normalizedType}:${normalizedCode}`)
    .digest("hex");
};

const safeGetJSON = async (key, namespace) => {
  const redis = getRedis();
  if (!redis) return null;
  try {
    const raw = await redis.get(key);
    if (!raw) {
      metrics.incCounter("cache_requests_total", { namespace, result: "miss" }, 1, "Cache lookup results");
      return null;
    }
    metrics.incCounter("cache_requests_total", { namespace, result: "hit" }, 1, "Cache lookup results");
    return JSON.parse(raw);
  } catch (error) {
    logger.warn("Cache read failed", { key, error: error.message });
    metrics.incCounter("cache_requests_total", { namespace, result: "error" }, 1, "Cache lookup results");
    return null;
  }
};

const safeSetJSON = async (key, value, ttlSeconds) => {
  const redis = getRedis();
  if (!redis) return false;
  try {
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
    return true;
  } catch (error) {
    logger.warn("Cache write failed", { key, error: error.message });
    return false;
  }
};

const safeDel = async (...keys) => {
  const redis = getRedis();
  if (!redis || keys.length === 0) return;
  try {
    await redis.del(...keys);
  } catch (error) {
    logger.warn("Cache delete failed", { keys, error: error.message });
  }
};

export const getCachedReview = (hash) =>
  safeGetJSON(`review:cache:${hash}`, "review");

export const setCachedReview = (hash, result, ttl = DEFAULT_REVIEW_CACHE_TTL) =>
  safeSetJSON(`review:cache:${hash}`, result, ttl);

export const getCachedUserStats = (userId) =>
  safeGetJSON(`stats:user:${userId}`, "user_stats");

export const setCachedUserStats = (userId, stats) =>
  safeSetJSON(`stats:user:${userId}`, stats, DEFAULT_STATS_CACHE_TTL);

export const getCachedUserHistory = (userId) =>
  safeGetJSON(`history:user:${userId}`, "user_history");

export const setCachedUserHistory = (userId, history) =>
  safeSetJSON(`history:user:${userId}`, history, DEFAULT_HISTORY_CACHE_TTL);

export const getCachedOrgStats = (orgId) =>
  safeGetJSON(`stats:org:${orgId}`, "org_stats");

export const setCachedOrgStats = (orgId, stats) =>
  safeSetJSON(`stats:org:${orgId}`, stats, DEFAULT_STATS_CACHE_TTL);

export const invalidateUserCaches = (userId) =>
  safeDel(`stats:user:${userId}`, `history:user:${userId}`);

export const invalidateOrgStatsCache = (orgId) =>
  safeDel(`stats:org:${orgId}`);

const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

export const revokeAccessToken = async (token, ttlSeconds = 900) => {
  const redis = getRedis();
  if (!redis || !token || ttlSeconds <= 0) return false;
  try {
    await redis.set(`auth:revoked:${hashToken(token)}`, "1", "EX", Math.ceil(ttlSeconds));
    return true;
  } catch (error) {
    logger.warn("Failed to revoke token in Redis", { error: error.message });
    return false;
  }
};

export const isAccessTokenRevoked = async (token) => {
  const redis = getRedis();
  if (!redis || !token) return false;
  try {
    const exists = await redis.exists(`auth:revoked:${hashToken(token)}`);
    return exists === 1;
  } catch (error) {
    logger.warn("Failed to check token revocation", { error: error.message });
    return false;
  }
};

// In-memory fallback for room state/presence when Redis is disconnected
const fallbackRoomUsers = new Map();
const fallbackRoomState = new Map();

export const addRoomUser = async (roomId, socketId, user) => {
  const redis = getRedis();
  if (!redis) {
    if (!fallbackRoomUsers.has(roomId)) fallbackRoomUsers.set(roomId, new Map());
    fallbackRoomUsers.get(roomId).set(socketId, user);
    return Array.from(fallbackRoomUsers.get(roomId).values());
  }

  const key = `room:${roomId}:users`;
  try {
    await redis.hset(key, socketId, JSON.stringify(user));
    await redis.expire(key, ROOM_STATE_TTL_SECONDS);
    const all = await redis.hgetall(key);
    return Object.values(all).map((entry) => JSON.parse(entry));
  } catch (error) {
    logger.warn("Redis addRoomUser failed", { roomId, error: error.message });
    return [user];
  }
};

export const removeRoomUser = async (roomId, socketId) => {
  const redis = getRedis();
  if (!redis) {
    const room = fallbackRoomUsers.get(roomId);
    if (!room) return [];
    room.delete(socketId);
    const list = Array.from(room.values());
    if (list.length === 0) {
      fallbackRoomUsers.delete(roomId);
      fallbackRoomState.delete(roomId);
    }
    return list;
  }

  const key = `room:${roomId}:users`;
  try {
    await redis.hdel(key, socketId);
    const all = await redis.hgetall(key);
    const users = Object.values(all).map((entry) => JSON.parse(entry));
    if (users.length === 0) {
      await redis.del(key);
    }
    return users;
  } catch (error) {
    logger.warn("Redis removeRoomUser failed", { roomId, error: error.message });
    return [];
  }
};

export const saveRoomState = async (roomId, state) => {
  const redis = getRedis();
  const payload = { ...state, updatedAt: new Date().toISOString() };
  if (!redis) {
    fallbackRoomState.set(roomId, payload);
    return;
  }
  try {
    await redis.set(
      `room:${roomId}:state`,
      JSON.stringify(payload),
      "EX",
      ROOM_STATE_TTL_SECONDS,
    );
  } catch (error) {
    logger.warn("Redis saveRoomState failed", { roomId, error: error.message });
  }
};

export const getRoomState = async (roomId) => {
  const redis = getRedis();
  if (!redis) {
    return fallbackRoomState.get(roomId) || null;
  }
  try {
    const raw = await redis.get(`room:${roomId}:state`);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    logger.warn("Redis getRoomState failed", { roomId, error: error.message });
    return null;
  }
};
