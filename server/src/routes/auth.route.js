import express from "express";
import {
  authcontroller,
  login,
  githubAuth,githubCallback
} from "../controllers/auth.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
const authRouter = express.Router();

authRouter.post("/register", authcontroller);
authRouter.post("/login", login);
authRouter.get("/github", githubAuth);
authRouter.get("/github/callback", githubCallback);
authRouter.post("/refresh", authRefresh);
authRouter.post('/logout',authMiddleWare,logout)

export default authRouter;
