import express from "express";
import { reviewcontroller } from "../controllers/review.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
const Reviewrouter = express.Router();

Reviewrouter.post("/submit", authMiddleWare, reviewcontroller);

export default Reviewrouter;
