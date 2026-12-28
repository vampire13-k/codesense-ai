import express from "express";
import {
  reviewcontroller,
  getReviewById,
  refactorCode,
} from "../controllers/review.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
import { getReviewHistory, getReviewStats } from "../controllers/stats.controller.js";
import { reviewPlanRateLimiter } from "../middleware/rateLimit.middleware.js";
import { idempotencyMiddleware } from "../middleware/idempotency.middleware.js";
import {
  validateBody,
  validateReviewSubmission,
  validateRefactorRequest,
} from "../middleware/validate.middleware.js";

const Reviewrouter = express.Router();

Reviewrouter.post(
  "/submit",
  authMiddleWare,
  reviewPlanRateLimiter,
  idempotencyMiddleware(),
  validateBody(validateReviewSubmission),
  reviewcontroller,
);
Reviewrouter.post(
  "/refactor",
  authMiddleWare,
  reviewPlanRateLimiter,
  validateBody(validateRefactorRequest),
  refactorCode,
);
Reviewrouter.get("/history", authMiddleWare, getReviewHistory);
Reviewrouter.get("/stats", authMiddleWare, getReviewStats);
Reviewrouter.get("/:reviewId", authMiddleWare, getReviewById);

export default Reviewrouter;
