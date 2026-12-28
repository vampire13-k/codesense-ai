import mongoose from "mongoose";
import Review from "../models/review.model.js";
import {
  getCachedUserStats,
  setCachedUserStats,
  getCachedUserHistory,
  setCachedUserHistory,
} from "../services/cache.service.js";

export const getReviewStats = async (req, res) => {
  try {
    const userId = req.user.userId;
    const cached = await getCachedUserStats(userId);
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.status(200).json({ stats: cached });
    }

    const stats = await Review.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          status: "completed",
        },
      },
      {
        $group: {
          _id: { $week: "$createdAt" },
          avgScore: { $avg: "$score" },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    await setCachedUserStats(userId, stats);
    res.setHeader("X-Cache", "MISS");
    return res.status(200).json({ stats });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getReviewHistory = async (req, res) => {
  try {
    const userId = req.user.userId;
    const cached = await getCachedUserHistory(userId);
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.status(200).json({ history: cached });
    }

    const result = await Review.find({
      userId: new mongoose.Types.ObjectId(userId),
      status: "completed",
    })
      .select("score language createdAt issues cacheHit processingTimeMs")
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    await setCachedUserHistory(userId, result);
    res.setHeader("X-Cache", "MISS");
    return res.status(200).json({ history: result });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
