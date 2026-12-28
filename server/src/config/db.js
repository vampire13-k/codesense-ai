import mongoose from "mongoose";
import logger from "../utils/logger.js";

const connectDB = async () => {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) {
    logger.error("MongoDB connection string missing (set MONGODB_URI or MONGO_URI)");
    process.exit(1);
  }

  try {
    await mongoose.connect(uri, {
      maxPoolSize: Number(process.env.MONGO_MAX_POOL_SIZE || 20),
      minPoolSize: Number(process.env.MONGO_MIN_POOL_SIZE || 2),
      serverSelectionTimeoutMS: Number(process.env.MONGO_TIMEOUT_MS || 10000),
      socketTimeoutMS: 45000,
    });
    logger.info("MongoDB connected", { host: mongoose.connection.host });
  } catch (error) {
    logger.error("MongoDB connection failed", { error });
    process.exit(1);
  }
};

export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
    logger.info("MongoDB disconnected");
  }
};

export const isDBReady = () => mongoose.connection.readyState === 1;

export default connectDB;
