import axios from "axios";
import crypto from "crypto";
import { submitReview } from "../services/review.service.js";
import logger from "../utils/logger.js";

const verifyGitHubSignature = (req) => {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) return true;

  const signature = req.headers["x-hub-signature-256"];
  if (!signature || typeof signature !== "string") return false;

  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), "utf8");
  const expected = `sha256=${crypto.createHmac("sha256", secret).update(rawBody).digest("hex")}`;
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
};

export const analyzePRUrl = async (req, res) => {
  try {
    const { prUrl } = req.body;
    if (!prUrl) {
      return res.status(400).json({ message: "GitHub PR URL is required" });
    }

    const regex = /github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/i;
    const match = prUrl.match(regex);

    if (!match) {
      return res.status(400).json({
        message: "Invalid GitHub PR URL format. Example: https://github.com/owner/repo/pull/12",
      });
    }

    const [, owner, repo, pullNumber] = match;

    const headers = {
      Accept: "application/vnd.github.v3.diff",
      "User-Agent": "CodeSense-AI",
    };

    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    const diffResponse = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}`,
      { headers, timeout: 10000 },
    );

    const diffContent = diffResponse.data;
    if (!diffContent || typeof diffContent !== "string") {
      return res.status(400).json({ message: "Could not retrieve diff for this PR" });
    }

    const result = await submitReview({
      userId: req.user.userId,
      code: diffContent.slice(0, 8000),
      language: "diff",
      type: "pr",
      prNumber: Number(pullNumber),
      repoUrl: `https://github.com/${owner}/${repo}`,
      correlationId: req.requestId,
    });

    return res.status(result.cacheHit ? 200 : 202).json({
      success: true,
      message: result.cacheHit
        ? "GitHub PR review served from cache"
        : "GitHub PR sent for AI review",
      reviewId: result.reviewId,
      cacheHit: result.cacheHit,
      score: result.score,
      issues: result.issues,
      owner,
      repo,
      pullNumber,
    });
  } catch (error) {
    return res.status(error.response?.status || 500).json({
      message: error.response?.data?.message || error.message || "Failed to analyze PR",
    });
  }
};

export const handleWebhook = async (req, res) => {
  try {
    if (!verifyGitHubSignature(req)) {
      return res.status(401).json({ message: "Invalid webhook signature" });
    }

    const event = req.headers["x-github-event"];
    if (event === "pull_request") {
      const { action, pull_request, repository } = req.body;
      if (["opened", "synchronize", "reopened"].includes(action) && pull_request) {
        logger.info("GitHub PR webhook received", {
          action,
          prNumber: pull_request.number,
          repository: repository?.full_name,
        });
      }
    }
    return res.status(200).json({ received: true });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
