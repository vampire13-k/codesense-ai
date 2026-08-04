import express from "express";
import { reviewcontroller, getReviewById } from "../controllers/review.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
import { getReviewHistory, getReviewStats } from "../controllers/stats.controller.js";
const Reviewrouter = express.Router();

Reviewrouter.post("/submit", authMiddleWare, reviewcontroller);
// specific routes first
Reviewrouter.get("/history", authMiddleWare, getReviewHistory)
Reviewrouter.get("/stats", authMiddleWare, getReviewStats)

// dynamic routes last
Reviewrouter.get("/:reviewId", authMiddleWare, getReviewById)

export default Reviewrouter;
