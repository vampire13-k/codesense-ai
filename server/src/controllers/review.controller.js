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
