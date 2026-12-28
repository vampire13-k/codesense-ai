import reviewModel from "../models/review.model.js";
import { submitReview } from "../services/review.service.js";
import Groq from "groq-sdk";
import CircuitBreaker from "../utils/circuitBreaker.js";
import logger from "../utils/logger.js";
import metrics from "../utils/metrics.js";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "mock_groq_key_for_tests" });

const refactorBreaker = new CircuitBreaker({
  name: "groq-refactor",
  failureThreshold: 5,
  resetTimeoutMs: 30000,
  onStateChange: ({ name, from, to }) => {
    logger.warn("Circuit breaker state transition", { breaker: name, from, to });
    metrics.setGauge("circuit_breaker_state", to === "OPEN" ? 1 : 0, { breaker: name }, "1 when circuit breaker is OPEN");
  },
});

export const reviewcontroller = async (req, res) => {
  try {
    const { code, language, type } = req.body;

    if (!code || !language || !type) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const userId = req.user.userId;
    if (!userId) {
      return res.status(400).json({
        message: "Valid user ID is required",
      });
    }

    const result = await submitReview({
      userId,
      code,
      language,
      type,
      correlationId: req.requestId,
    });

    if (result.cacheHit) {
      return res.status(200).json({
        status: true,
        message: "Served from cache",
        reviewId: result.reviewId,
        cacheHit: true,
        score: result.score,
        issues: result.issues,
        correlationId: result.correlationId,
      });
    }

    return res.status(202).json({
      status: true,
      message: "Successfully sent to queue",
      reviewId: result.reviewId,
      cacheHit: false,
      correlationId: result.correlationId,
    });
  } catch (error) {
    return res.status(503).json({ message: error.message || "Failed to enqueue review" });
  }
};

export const getReviewById = async (req, res) => {
  try {
    const reviewId = req.params.reviewId;
    if (!reviewId) {
      return res.status(404).json({
        message: "reviewId is not available",
      });
    }
    const review = await reviewModel.findById(reviewId);

    if (!review) {
      return res.status(404).json({
        message: "Review not found",
      });
    }
    const userId = req.user.userId;
    if (userId !== review.userId.toString()) {
      return res.status(403).json({ message: "Unauthorized access to review" });
    }
    return res.status(200).json({
      review,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};

export const refactorCode = async (req, res) => {
  try {
    const { code, language, issues } = req.body;
    if (!code || !language) {
      return res.status(400).json({ message: "Code and language are required" });
    }

    const prompt = `You are a senior principal staff engineer. Refactor the following ${language} code to fix all performance, security, style, and reliability issues.

Original Code:
\`\`\`${language}
${code}
\`\`\`

Detected Issues:
${JSON.stringify(issues || [], null, 2)}

Requirements:
- Fix all critical and warning issues.
- Preserve original logic and signatures unless broken.
- Add helpful JSDoc/inline comments explaining improvements.
- Return ONLY the clean refactored source code. Do NOT wrap in markdown backticks or explanations.`;

    const response = await refactorBreaker.execute(() =>
      groq.chat.completions.create({
        model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
      }),
    );

    let refactoredCode = response.choices[0]?.message?.content || "";
    refactoredCode = refactoredCode.replace(/^```[a-zA-Z]*\n/gi, "").replace(/\n```$/g, "").trim();

    return res.status(200).json({
      success: true,
      refactoredCode,
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      message: error.message || "Failed to refactor code",
    });
  }
};
