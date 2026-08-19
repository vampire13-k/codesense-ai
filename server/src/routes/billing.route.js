import express from "express";
import {
  createOrder,
  verifyPayment,
  handleWebhook,
} from "../controllers/billing.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";

const billingRouter = express.Router();

billingRouter.post("/create-order", authMiddleWare, createOrder);
billingRouter.post("/verify", authMiddleWare, verifyPayment);

export default billingRouter;
