import jwt from "jsonwebtoken";
import { isAccessTokenRevoked } from "../services/cache.service.js";

export const authMiddleWare = async (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) {
    return res.status(401).json({
      message: "Token is not exists",
    });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    const revoked = await isAccessTokenRevoked(token);
    if (revoked) {
      return res.status(401).json({ message: "Token has been revoked" });
    }
    req.user = decoded;
    req.accessToken = token;
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({
      status: false,
      message: "Forbidden: insufficient permissions",
    });
  }
  return next();
};
