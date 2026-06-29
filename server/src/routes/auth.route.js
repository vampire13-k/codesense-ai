import express from "express";
import authcontroller from "../controllers/auth.controller.js";
const authRouter = express.Router();

authRouter.post("/register", authcontroller);

export default authRouter;
