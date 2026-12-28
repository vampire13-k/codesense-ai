import express from "express";
import {
  getQueues,
  replayDLQ,
  getFailedReviews,
  publishInternalEvent,
} from "../controllers/ops.controller.js";
import { authMiddleWare, requireRole } from "../middleware/auth.middleware.js";

const opsRouter = express.Router();

opsRouter.post("/internal/review-event", publishInternalEvent);
opsRouter.get("/queues", authMiddleWare, requireRole("admin"), getQueues);
opsRouter.post("/dlq/replay", authMiddleWare, requireRole("admin"), replayDLQ);
opsRouter.get("/reviews/failed", authMiddleWare, requireRole("admin"), getFailedReviews);

export default opsRouter;
