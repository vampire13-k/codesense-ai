import { getChannel } from "../config/rabbitmq.js";
import REVIEW_QUEUE from "../config/rabbitmq.js"
import Review from "../models/review.model.js";
export const submitReview = async ({ userId, code, language, type }) => {
  try {
    const channel = getChannel();
    const review = new Review({
      userId: userId,
      code: code,
      language: language,
      type: type,
      status: "pending",
    });
    await review.save();
    await channel.sendToQueue(
      REVIEW_QUEUE,
      Buffer.from(JSON.stringify({ reviewId: review._id })),
      { persistent: true },
    );
    return review._id;
  } catch (error) {
    console.error(error);
  }
};
