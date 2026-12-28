import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("Auth Validation API", () => {
  it("POST /api/auth/register with missing fields should return 400", async () => {
    const res = await request(app).post("/api/auth/register").send({
      email: "test@example.com",
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain("All fields are required");
  });

  it("POST /api/auth/login with missing password should return 401", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: "test@example.com",
    });
    expect(res.status).toBe(401);
    expect(res.body.message).toContain("password is required");
  });
});
