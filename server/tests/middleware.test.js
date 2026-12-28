import { describe, it, expect, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import {
  createRateLimiter,
  resetFallbackRateLimits,
} from "../src/middleware/rateLimit.middleware.js";
import {
  idempotencyMiddleware,
  resetFallbackIdempotency,
} from "../src/middleware/idempotency.middleware.js";
import {
  validateReviewSubmission,
  validatePrAnalysisRequest,
  validateOrgCreate,
} from "../src/middleware/validate.middleware.js";
import { computeReviewHash } from "../src/services/cache.service.js";

describe("Rate limiter middleware", () => {
  beforeEach(() => resetFallbackRateLimits());

  it("allows requests within window and returns 429 once exceeded", async () => {
    const app = express();
    app.get(
      "/limited",
      createRateLimiter({ name: "unit", max: 2, windowMs: 60000 }),
      (_req, res) => res.json({ ok: true }),
    );

    const r1 = await request(app).get("/limited");
    expect(r1.status).toBe(200);
    expect(r1.headers["x-ratelimit-limit"]).toBe("2");
    expect(r1.headers["x-ratelimit-remaining"]).toBe("1");

    const r2 = await request(app).get("/limited");
    expect(r2.status).toBe(200);
    expect(r2.headers["x-ratelimit-remaining"]).toBe("0");

    const r3 = await request(app).get("/limited");
    expect(r3.status).toBe(429);
    expect(r3.headers).toHaveProperty("retry-after");
  });
});

describe("Idempotency middleware", () => {
  beforeEach(() => resetFallbackIdempotency());

  it("replays cached response for duplicate Idempotency-Key", async () => {
    let calls = 0;
    const app = express();
    app.use(express.json());
    app.post("/submit", idempotencyMiddleware(), (_req, res) => {
      calls += 1;
      res.status(201).json({ callNumber: calls });
    });

    const first = await request(app)
      .post("/submit")
      .set("Idempotency-Key", "req-key-1")
      .send({});
    const second = await request(app)
      .post("/submit")
      .set("Idempotency-Key", "req-key-1")
      .send({});

    expect(first.status).toBe(201);
    expect(first.body.callNumber).toBe(1);
    expect(second.status).toBe(201);
    expect(second.body.callNumber).toBe(1);
    expect(second.headers["x-idempotency-replayed"]).toBe("true");
    expect(calls).toBe(1);
  });
});

describe("Validation helpers and review hashing", () => {
  it("validates review submissions", () => {
    expect(
      validateReviewSubmission({ code: "const x = 1;", language: "javascript", type: "manual" }),
    ).toBeNull();
    expect(
      validateReviewSubmission({ code: "const x = 1;", language: "cobol", type: "manual" }),
    ).toContain("Unsupported language");
    expect(
      validateReviewSubmission({ code: "const x = 1;", language: "javascript", type: "bad" }),
    ).toContain("Invalid review type");
  });

  it("validates GitHub PR URLs and org slugs", () => {
    expect(
      validatePrAnalysisRequest({ prUrl: "https://github.com/org/repo/pull/99" }),
    ).toBeNull();
    expect(
      validatePrAnalysisRequest({ prUrl: "https://example.com/not-a-pr" }),
    ).toContain("Invalid GitHub PR URL");
    expect(validateOrgCreate({ name: "Core", slug: "core-team" })).toBeNull();
    expect(validateOrgCreate({ name: "Core", slug: "Core Team!" })).toContain("Slug");
  });

  it("produces deterministic SHA-256 hashes invariant to CRLF and casing", () => {
    const h1 = computeReviewHash({ code: "line1\r\nline2  ", language: "JavaScript", type: "Manual" });
    const h2 = computeReviewHash({ code: "line1\nline2", language: "javascript", type: "manual" });
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
  });
});
