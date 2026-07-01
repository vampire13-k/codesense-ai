import express from "express";
import { authcontroller, login } from "../controllers/auth.controller.js";
const authRouter = express.Router();


authRouter.post("/register", authcontroller);
authRouter.post("/login", login);

export default authRouter;
