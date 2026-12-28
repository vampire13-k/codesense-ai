import dotenv from "dotenv";
dotenv.config();

import { createServer } from "http";
import app from "./src/app.js";
import connectDB, { disconnectDB } from "./src/config/db.js";
import { connectRedis, disconnectRedis } from "./src/config/redis.js";
import { connectRabbitMQ, closeRabbitMQ } from "./src/config/rabbitmq.js";
import { initSocket, closeSocket } from "./src/config/socket.js";
import logger from "./src/utils/logger.js";

const PORT = Number(process.env.PORT || 3000);
const SHUTDOWN_TIMEOUT_MS = Number(process.env.SHUTDOWN_TIMEOUT_MS || 15000);

let httpServer = null;
let shuttingDown = false;

const shutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("Graceful shutdown initiated", { signal });

  const forceTimer = setTimeout(() => {
    logger.error("Graceful shutdown timed out; forcing exit");
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceTimer.unref();

  try {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(() => resolve()));
      logger.info("HTTP server stopped accepting connections");
    }
    await closeSocket();
    await closeRabbitMQ();
    await disconnectRedis();
    await disconnectDB();
    clearTimeout(forceTimer);
    logger.info("Graceful shutdown complete");
    process.exit(0);
  } catch (error) {
    logger.error("Error during shutdown", { error });
    process.exit(1);
  }
};

const bootstrap = async () => {
  await connectDB();
  await connectRedis();
  try {
    await connectRabbitMQ();
  } catch (error) {
    logger.warn("Starting API while RabbitMQ reconnects", { error: error.message });
  }

  httpServer = createServer(app);
  initSocket(httpServer);

  httpServer.listen(PORT, () => {
    logger.info("API server listening", { port: PORT, env: process.env.NODE_ENV || "development" });
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled promise rejection", { reason: String(reason) });
});
process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception", { error });
  shutdown("uncaughtException");
});

bootstrap().catch((error) => {
  logger.error("Server bootstrap failed", { error });
  process.exit(1);
});
