import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("GitHub Integration API", () => {
  it("POST /api/github/webhook should acknowledge pull_request payload", async () => {
    const res = await request(app)
      .post("/api/github/webhook")
      .set("x-github-event", "pull_request")
      .send({
        action: "opened",
        pull_request: { number: 42 },
        repository: { full_name: "owner/repo" },
      });
    expect(res.status).toBe(200);
    expect(res.body.received).toBe(true);
  });

  it("POST /api/github/pr without auth token should return 401", async () => {
    const res = await request(app).post("/api/github/pr").send({
      prUrl: "https://github.com/facebook/react/pull/28000",
    });
    expect(res.status).toBe(401);
  });
});
