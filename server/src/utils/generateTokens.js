import crypto from "crypto";
import jwt from "jsonwebtoken";

export const generateAccessTokens = async (userId, role = "user") => {
  return jwt.sign(
    {
      userId: userId.toString(),
      role,
      jti: crypto.randomUUID(),
    },
    process.env.JWT_ACCESS_SECRET,
    {
      expiresIn: process.env.JWT_ACCESS_EXPIRY || "15m",
    },
  );
};

export const generateRefreshToken = async (userId) => {
  return jwt.sign(
    {
      userId: userId.toString(),
      jti: crypto.randomUUID(),
    },
    process.env.JWT_REFRESH_SECRET,
    {
      expiresIn: process.env.JWT_REFRESH_EXPIRY || "7d",
    },
  );
};
