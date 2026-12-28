import express from "express";
import cors from "cors";
import helmet from "helmet";
import authRouter from "./routes/auth.route.js";
import Reviewrouter from "./routes/review.route.js";
import organizationRouter from "./routes/organization.route.js";
import billingRouter from "./routes/billing.route.js";
import githubRouter from "./routes/github.route.js";
import healthRouter from "./routes/health.route.js";
import opsRouter from "./routes/ops.route.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { requestContextMiddleware } from "./middleware/requestContext.middleware.js";
import { apiRateLimiter } from "./middleware/rateLimit.middleware.js";
import { handleWebhook } from "./controllers/billing.controller.js";
import { getMetrics } from "./controllers/health.controller.js";

const app = express();

app.disable("x-powered-by");
app.use(helmet());

const clientOrigin = process.env.CLIENT_URL || "http://localhost:5173";

app.use(
  cors({
    origin: [clientOrigin, "http://localhost:5173"],
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Idempotency-Key",
      "X-Request-Id",
    ],
    exposedHeaders: [
      "X-Request-Id",
      "X-Cache",
      "X-Idempotency-Replayed",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
      "Retry-After",
    ],
  }),
);

app.use(requestContextMiddleware);

app.use(
  "/api/billing/webhook",
  express.raw({ type: "application/json" }),
  handleWebhook,
);

app.use(
  express.json({
    limit: process.env.REQUEST_BODY_LIMIT || "256kb",
    verify: (req, _res, buf) => {
      if (req.originalUrl?.startsWith("/api/github/webhook")) {
        req.rawBody = buf;
      }
    },
  }),
);

app.get("/api/metrics", getMetrics);
app.use("/api/health", healthRouter);
app.use("/api/ops", opsRouter);

app.use("/api", apiRateLimiter);
app.use("/api/auth", authRouter);
app.use("/api/review", Reviewrouter);
app.use("/api/org", organizationRouter);
app.use("/api/billing", billingRouter);
app.use("/api/github", githubRouter);

app.use(errorMiddleware);
export default app;
