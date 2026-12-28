import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import jwt from "jsonwebtoken";
import {
  getPubClient,
  getSubClient,
  createRedisDuplicate,
  REVIEW_EVENTS_CHANNEL,
} from "./redis.js";
import {
  addRoomUser,
  removeRoomUser,
  saveRoomState,
  getRoomState,
  isAccessTokenRevoked,
} from "../services/cache.service.js";
import logger from "../utils/logger.js";
import metrics from "../utils/metrics.js";

let io = null;
let eventSubClient = null;
let connectedClients = 0;

export const emitReviewEvent = (event) => {
  if (!io || !event?.reviewId) return;
  const payload = {
    reviewId: event.reviewId,
    status: event.status || "completed",
    score: event.score,
    issues: event.issues || [],
    errorReason: event.errorReason,
    cacheHit: Boolean(event.cacheHit),
    processingTimeMs: event.processingTimeMs,
  };

  if (event.userId) {
    io.to(event.userId.toString()).emit(`review:${event.reviewId}`, payload);
  }
  io.emit(`room:review:${event.reviewId}`, payload);
};

const setupRedisBridge = async (socketServer) => {
  try {
    const pub = await getPubClient();
    const sub = await getSubClient();
    if (pub && sub) {
      socketServer.adapter(createAdapter(pub, sub));
      logger.info("Socket.IO Redis adapter attached for horizontal scaling");
    }

    eventSubClient = await createRedisDuplicate("review-events-sub");
    if (eventSubClient) {
      await eventSubClient.subscribe(REVIEW_EVENTS_CHANNEL);
      eventSubClient.on("message", (channel, message) => {
        if (channel !== REVIEW_EVENTS_CHANNEL) return;
        try {
          const event = JSON.parse(message);
          emitReviewEvent(event);
        } catch (error) {
          logger.warn("Failed to parse review event from Redis Pub/Sub", {
            error: error.message,
          });
        }
      });
      logger.info("Subscribed to Redis review event channel", {
        channel: REVIEW_EVENTS_CHANNEL,
      });
    }
  } catch (error) {
    logger.warn("Socket.IO Redis bridge unavailable; running single-node mode", {
      error: error.message,
    });
  }
};

export const initSocket = (httpServer) => {
  const allowedOrigin = process.env.CLIENT_URL || "http://localhost:5173";
  io = new Server(httpServer, {
    cors: {
      origin: [allowedOrigin, "http://localhost:5173"],
      credentials: true,
      methods: ["GET", "POST"],
    },
    pingTimeout: 20000,
    pingInterval: 25000,
  });

  // Attach JWT identity when clients provide a bearer token during handshake
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || !process.env.JWT_ACCESS_SECRET) {
      return next();
    }
    try {
      const revoked = await isAccessTokenRevoked(token);
      if (revoked) {
        return next(new Error("Authentication token revoked"));
      }
      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
      socket.authenticatedUserId = decoded.userId;
      return next();
    } catch {
      return next();
    }
  });

  setupRedisBridge(io);

  io.on("connection", (socket) => {
    connectedClients += 1;
    metrics.setGauge("socketio_connected_clients", connectedClients, {}, "Active Socket.IO clients");

    socket.on("join", (userId) => {
      const resolvedId = socket.authenticatedUserId || userId;
      if (resolvedId) {
        socket.join(resolvedId.toString());
      }
    });

    // Collaborative room lifecycle backed by Redis hashes/keys
    socket.on("room:join", async ({ roomId, user }) => {
      if (!roomId || !user) return;
      socket.join(roomId);
      socket.roomId = roomId;
      socket.user = user;

      const [usersList, existingState] = await Promise.all([
        addRoomUser(roomId, socket.id, user),
        getRoomState(roomId),
      ]);

      io.to(roomId).emit("room:users", usersList);
      socket.to(roomId).emit("room:user-joined", user);

      if (existingState?.code !== undefined) {
        socket.emit("room:code-update", {
          code: existingState.code,
          language: existingState.language,
          senderId: "system",
        });
      }
    });

    socket.on("room:code-change", async ({ roomId, code, language }) => {
      if (!roomId) return;
      await saveRoomState(roomId, { code, language });
      socket.to(roomId).emit("room:code-update", {
        code,
        language,
        senderId: socket.id,
      });
    });

    socket.on("room:cursor-move", ({ roomId, cursor }) => {
      if (!roomId) return;
      socket.to(roomId).emit("room:cursor-update", {
        socketId: socket.id,
        user: socket.user,
        cursor,
      });
    });

    socket.on("room:chat-message", ({ roomId, message }) => {
      if (!roomId || typeof message !== "string" || !message.trim()) return;
      io.to(roomId).emit("room:new-chat", {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        user: socket.user,
        message: message.trim().slice(0, 2000),
        timestamp: new Date().toISOString(),
      });
    });

    socket.on("room:trigger-review", ({ roomId }) => {
      if (!roomId) return;
      io.to(roomId).emit("room:review-started");
    });

    socket.on("disconnect", async () => {
      connectedClients = Math.max(0, connectedClients - 1);
      metrics.setGauge("socketio_connected_clients", connectedClients, {}, "Active Socket.IO clients");

      if (socket.roomId) {
        const usersList = await removeRoomUser(socket.roomId, socket.id);
        io.to(socket.roomId).emit("room:users", usersList);
      }
    });
  });

  return io;
};

export const closeSocket = async () => {
  if (eventSubClient) {
    try {
      await eventSubClient.quit();
    } catch {
      eventSubClient.disconnect();
    }
    eventSubClient = null;
  }
  if (io) {
    await new Promise((resolve) => io.close(() => resolve()));
    io = null;
    logger.info("Socket.IO server closed");
  }
};

export const getIO = () => {
  if (!io) throw new Error("Socket.io not initialized");
  return io;
};
