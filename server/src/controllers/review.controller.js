import reviewModel from "../models/review.model.js";
import { submitReview } from "../services/review.service.js";

export const reviewcontroller = async (req, res) => {
  try {
    const code = req.body.code;
    const language = req.body.language;
    const type = req.body.type;

    if (!code || !language || !type) {
      return res.status(400).json({ message: "all fields are required" });
    }

    const userId = req.user.userId;
    if (!userId) {
      return res.status(400).json({
        message: "required valid user id",
      });
    }
    const reviewId = await submitReview({ userId, code, language, type });
    return res.status(201).json({
      status: true,
      message: "Successfully sent to queue",
      reviewId,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getReviewById = async (req, res) => {
  try {
    const reviewId = req.params.reviewId;
    if (!reviewId) {
      return res.status(404).json({
        message: "reviewId is  not avaialble",
      });
    }
    const review = await reviewModel.findById(reviewId);
    console.log("-review", review);

    if (!review) {
      return res.status(404).json({
        message: "review is not avaialble",
      });
    }
    const userId = req.user.userId;
    if (userId !== review.userId.toString()) {
      return res.status(403).json({ message: "Unauthorized" });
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
