import express from "express";
import {
  register,
  login,
  githubAuth,
  githubCallback,
  refresh,
  logout,
} from "../controllers/auth.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
import { authRateLimiter } from "../middleware/rateLimit.middleware.js";

const authRouter = express.Router();

authRouter.post("/register", authRateLimiter, register);
authRouter.post("/login", authRateLimiter, login);
authRouter.get("/github", githubAuth);
authRouter.get("/github/callback", githubCallback);
authRouter.post("/refresh", authRateLimiter, refresh);
authRouter.post("/logout", authMiddleWare, logout);

export default authRouter;
