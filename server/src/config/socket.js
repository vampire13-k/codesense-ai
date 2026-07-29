import { Server } from "socket.io";

let io = null;

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: "http://localhost:5173",
      credentials: true,
    },
  });
  io.on("connection", (socket) => {
    console.log("Client connected", socket.id);

    socket.on("join", (userId) => {
      socket.join(userId);
    });

    socket.on("review:completed", ({ userId, reviewId, score, issues }) => {
      io.to(userId).emit(`review:${reviewId}`, {
        status: "completed",
        score,
        issues,
      });
    });    

    socket.on("disconnect", () => {
      console.log("Client disconnected", socket.id);
    });
  });
  return io;
};

export const getIO = () => {
  if (!io) throw new Error("Socket.io not initialized");
  return io;
};
