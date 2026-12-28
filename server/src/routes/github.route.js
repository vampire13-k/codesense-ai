import express from "express";
import { analyzePRUrl, handleWebhook } from "../controllers/github.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
import { reviewPlanRateLimiter } from "../middleware/rateLimit.middleware.js";
import { idempotencyMiddleware } from "../middleware/idempotency.middleware.js";
import {
  validateBody,
  validatePrAnalysisRequest,
} from "../middleware/validate.middleware.js";

const githubRouter = express.Router();

githubRouter.post(
  "/pr",
  authMiddleWare,
  reviewPlanRateLimiter,
  idempotencyMiddleware(),
  validateBody(validatePrAnalysisRequest),
  analyzePRUrl,
);
githubRouter.post("/webhook", handleWebhook);

export default githubRouter;
