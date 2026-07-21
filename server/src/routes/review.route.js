import express from "express";
import { reviewcontroller,getReviewById } from "../controllers/review.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
const Reviewrouter = express.Router();

Reviewrouter.post("/submit", authMiddleWare, reviewcontroller);
Reviewrouter.get("/:reviewId", authMiddleWare, getReviewById);

export default Reviewrouter;
