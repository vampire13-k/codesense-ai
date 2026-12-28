import Razorpay from "razorpay";
import User from "../models/user.model.js";
import crypto from "crypto";
import { getRedis } from "../config/redis.js";
import logger from "../utils/logger.js";

const getRazorpay = () =>
  new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });

const PLANS = {
  pro: {
    amount: 49900,
    currency: "INR",
  },
  team: {
    amount: 199900,
    currency: "INR",
  },
};

const safeCompareHex = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const invalidateUserPlanCache = async (userId) => {
  const redis = getRedis();
  if (!redis || !userId) return;
  try {
    await redis.del(`user:plan:${userId.toString()}`);
  } catch {
    // Non-fatal cache invalidation failure
  }
};

export const createOrder = async (req, res) => {
  try {
    const { plan } = req.body;
    if (!PLANS[plan]) {
      return res.status(400).json({ message: "Invalid plan" });
    }
    const razorpay = getRazorpay();
    const order = await razorpay.orders.create({
      amount: PLANS[plan].amount,
      currency: PLANS[plan].currency,
      receipt: `receipt_${Date.now()}`,
    });

    return res.status(201).json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const verifyPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan } =
      req.body;
    if (!PLANS[plan]) {
      return res.status(400).json({ message: "Invalid plan" });
    }
    const body = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (!safeCompareHex(expectedSignature, razorpay_signature)) {
      return res.status(400).json({ message: "Invalid payment signature" });
    }

    await User.findByIdAndUpdate(req.user.userId, { plan });
    await invalidateUserPlanCache(req.user.userId);
    return res.status(200).json({
      message: "Successfully purchased",
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const handleWebhook = async (req, res) => {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) {
      logger.error("RAZORPAY_WEBHOOK_SECRET is not configured");
      return res.status(500).json({ message: "Webhook secret not configured" });
    }

    const signature = req.headers["x-razorpay-signature"];
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(JSON.stringify(req.body || {}), "utf8");

    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");

    if (!safeCompareHex(expectedSignature, signature)) {
      return res.status(400).json({ message: "Invalid webhook signature" });
    }

    const payload = Buffer.isBuffer(req.body)
      ? JSON.parse(rawBody.toString("utf8"))
      : req.body;

    if (payload.event === "payment.captured") {
      const email = payload.payload?.payment?.entity?.email;
      if (email) {
        const user = await User.findOneAndUpdate(
          { email },
          { plan: "pro" },
          { new: true },
        );
        if (user) {
          await invalidateUserPlanCache(user._id);
        }
      }
    }
    return res.status(200).json({ received: true });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
