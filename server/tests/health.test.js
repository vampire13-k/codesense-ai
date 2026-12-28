import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("Health, Probes & Metrics API", () => {
  it("GET /api/health returns system status and service dependencies", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("status");
    expect(res.body).toHaveProperty("services");
    expect(res.body.services).toHaveProperty("database");
    expect(res.body.services).toHaveProperty("redis");
    expect(res.body.services).toHaveProperty("rabbitmq");
    expect(res.headers).toHaveProperty("x-request-id");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("GET /api/health/live returns alive status", async () => {
    const res = await request(app).get("/api/health/live");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("alive");
    expect(typeof res.body.uptimeSeconds).toBe("number");
  });

  it("GET /api/health/ready returns 503 when dependencies are disconnected", async () => {
    const res = await request(app).get("/api/health/ready");
    expect(res.status).toBe(503);
    expect(res.body.ready).toBe(false);
    expect(res.body).toHaveProperty("checks");
  });

  it("GET /api/metrics exposes Prometheus text format", async () => {
    const res = await request(app).get("/api/metrics");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/plain");
    expect(res.text).toContain("process_uptime_seconds");
    expect(res.text).toContain("nodejs_heap_used_bytes");
  });

  it("propagates caller-supplied X-Request-Id header", async () => {
    const res = await request(app)
      .get("/api/health/live")
      .set("X-Request-Id", "trace-abc-123");
    expect(res.headers["x-request-id"]).toBe("trace-abc-123");
  });
});
