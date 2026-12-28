import crypto from "crypto";
import logger from "../utils/logger.js";
import metrics from "../utils/metrics.js";

export const requestContextMiddleware = (req, res, next) => {
  const incomingId = req.headers["x-request-id"];
  const requestId =
    typeof incomingId === "string" && incomingId.trim().length > 0
      ? incomingId.trim().slice(0, 128)
      : crypto.randomUUID();

  req.requestId = requestId;
  req.log = logger.child({ requestId });
  res.setHeader("X-Request-Id", requestId);

  const startedAt = process.hrtime.bigint();

  res.on("finish", () => {
    const durationSeconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
    const routePath = req.route?.path
      ? `${req.baseUrl || ""}${req.route.path}`
      : req.path || "unknown";
    const status = String(res.statusCode);

    metrics.incCounter(
      "http_requests_total",
      { method: req.method, route: routePath, status },
      1,
      "Total HTTP requests",
    );
    metrics.observeHistogram(
      "http_request_duration_seconds",
      durationSeconds,
      { method: req.method, route: routePath, status },
      undefined,
      "HTTP request latency in seconds",
    );

    if (req.path !== "/api/health/live" && req.path !== "/api/metrics") {
      req.log.info("HTTP request completed", {
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Math.round(durationSeconds * 1000),
      });
    }
  });

  next();
};
