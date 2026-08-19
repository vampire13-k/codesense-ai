import Razorpay from "razorpay";
import User from "../models/user.model.js";
import crypto from "crypto";

// Replace with a function:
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
    console.log("order", order);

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
    const body = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ message: "Invalid payment signature" });
    }

    await User.findByIdAndUpdate(req.user.userId, { plan });
    return res.status(200).json({
      message: "Successfully purchased",
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const handleWebhook = async (req, res) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(JSON.stringify(req.body))
      .digest("hex");
    if (expectedSignature !== signature) {
      return res.status(400).json({ message: "Invalid webhook signature" });
    }
    const event = req.body.event;
    if (event === "payment.captured") {
      const email = req.body.payload.payment.entity.email;
      await User.findOneAndUpdate({ email }, { plan: "pro" });
    }
    return res.status(200).json({ received: true });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
