import { describe, it, expect, beforeAll, afterAll } from "vitest";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../src/app.js";

describe("Ops & RBAC API", () => {
  const previousSecret = process.env.JWT_ACCESS_SECRET;
  const previousInternal = process.env.INTERNAL_EVENT_SECRET;

  beforeAll(() => {
    process.env.JWT_ACCESS_SECRET = "test-access-secret-for-vitest";
    process.env.INTERNAL_EVENT_SECRET = "test-internal-event-secret";
  });

  afterAll(() => {
    process.env.JWT_ACCESS_SECRET = previousSecret;
    process.env.INTERNAL_EVENT_SECRET = previousInternal;
  });

  it("rejects unauthenticated access to /api/ops/queues", async () => {
    const res = await request(app).get("/api/ops/queues");
    expect(res.status).toBe(401);
  });

  it("rejects non-admin user access to /api/ops/queues", async () => {
    const token = jwt.sign(
      { userId: "507f1f77bcf86cd799439011", role: "user" },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: "5m" },
    );
    const res = await request(app)
      .get("/api/ops/queues")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it("returns 503 for admin when RabbitMQ is offline", async () => {
    const token = jwt.sign(
      { userId: "507f1f77bcf86cd799439011", role: "admin" },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: "5m" },
    );
    const res = await request(app)
      .get("/api/ops/queues")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(503);
  });

  it("protects /api/ops/internal/review-event with shared secret", async () => {
    const badRes = await request(app)
      .post("/api/ops/internal/review-event")
      .set("x-internal-secret", "wrong-secret")
      .send({ reviewId: "123", status: "completed" });
    expect(badRes.status).toBe(401);

    const okRes = await request(app)
      .post("/api/ops/internal/review-event")
      .set("x-internal-secret", "test-internal-event-secret")
      .send({ reviewId: "123", status: "completed" });
    expect(okRes.status).toBe(202);
  });
});
