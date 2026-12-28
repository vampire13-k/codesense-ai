import express from "express";
import {
  createOrder,
  verifyPayment,
} from "../controllers/billing.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
import { idempotencyMiddleware } from "../middleware/idempotency.middleware.js";

const billingRouter = express.Router();

billingRouter.post("/create-order", authMiddleWare, idempotencyMiddleware(), createOrder);
billingRouter.post("/verify", authMiddleWare, verifyPayment);

export default billingRouter;
