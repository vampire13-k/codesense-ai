import express from "express";
import cors from "cors";
import authRouter from "./routes/auth.route.js";
import Reviewrouter from "./routes/review.route.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import organizationRouter from "./routes/organization.route.js";
import billingRouter from "./routes/billing.route.js";
import { handleWebhook } from "./controllers/billing.controller.js";

const app = express();

app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(
  "/api/billing/webhook",
  express.raw({ type: "application/json" }),
  handleWebhook,
);

app.use(express.json());
app.use("/api/auth", authRouter);
app.use("/api/review", Reviewrouter);
app.use("/api/org", organizationRouter);
app.use("/api/billing", billingRouter);
app.use(errorMiddleware);
export default app;
