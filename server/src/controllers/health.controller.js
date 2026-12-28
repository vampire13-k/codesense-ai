import { isDBReady } from "../config/db.js";
import { isRedisReady } from "../config/redis.js";
import { isRabbitMQReady, getQueueStats } from "../config/rabbitmq.js";
import metrics from "../utils/metrics.js";

export const checkHealth = async (req, res) => {
  const dbReady = isDBReady();
  const redisReady = isRedisReady();
  const mqReady = isRabbitMQReady();
  const uptimeSeconds = Math.floor(process.uptime());

  const queues = mqReady ? await getQueueStats().catch(() => null) : null;

  return res.status(200).json({
    status: dbReady && mqReady ? "OK" : "DEGRADED",
    timestamp: new Date().toISOString(),
    uptimeSeconds,
    services: {
      database: dbReady ? "healthy" : "unhealthy",
      redis: redisReady ? "healthy" : process.env.REDIS_URL ? "unhealthy" : "disabled",
      rabbitmq: mqReady ? "healthy" : process.env.RABBITMQ_URL ? "unhealthy" : "disabled",
      groqLLM: process.env.GROQ_API_KEY ? "configured" : "missing_key",
    },
    queues,
  });
};

export const checkLiveness = (req, res) => {
  return res.status(200).json({
    status: "alive",
    uptimeSeconds: Math.floor(process.uptime()),
  });
};

export const checkReadiness = async (req, res) => {
  const dbReady = isDBReady();
  const mqReady = isRabbitMQReady();
  const redisConfigured = Boolean(process.env.REDIS_URL);
  const redisReady = !redisConfigured || isRedisReady();

  const ready = dbReady && mqReady && redisReady;
  return res.status(ready ? 200 : 503).json({
    ready,
    checks: {
      database: dbReady,
      rabbitmq: mqReady,
      redis: redisConfigured ? isRedisReady() : "disabled",
    },
  });
};

export const getMetrics = (req, res) => {
  res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
  return res.status(200).send(metrics.render());
};
