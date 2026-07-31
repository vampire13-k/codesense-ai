import dotenv from "dotenv";
dotenv.config();

import connectDB from "./src/config/db.js";
import REVIEW_QUEUE, {
  connectRabbitMQ,
  getChannel,
} from "./src/config/rabbitmq.js";
import reviewModel from "./src/models/review.model.js";
import Groq from "groq-sdk";
import { io as socketClient } from "socket.io-client";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const socket = socketClient("http://localhost:3000");
const start = async () => {
  await connectDB();
  await connectRabbitMQ();
  const channel = getChannel();
  channel.prefetch(1);

  channel.consume(
    REVIEW_QUEUE,
    async (message) => {
      let reviewId = null;
      try {
        const parsed = JSON.parse(message.content.toString());
        reviewId = parsed.reviewId;

        const review = await reviewModel.findByIdAndUpdate(
          reviewId,
          { $set: { status: "processing" } },
          { new: true },
        );

        if (!review) {
          channel.ack(message);
          return;
        }

        const response = await groq.chat.completions.create({
          model: "llama-3.3-70b-versatile",
          messages: [
            {
              role: "user",
              content: `You are an expert code reviewer. Review the following ${review.language} code and identify all issues.

Code to review:
\`\`\`${review.language}
${review.code}
\`\`\`

Rules:
- Never criticize without explaining why
- Only report issues likely to improve the code
- Prioritize: Bugs > Security > Performance > Readability > Style

Respond ONLY with valid JSON, no markdown backticks, no explanation:
{
  "score": <number 0-100>,
  "issues": [
    {
      "line": <number>,
      "severity": <"critical" | "warning" | "suggestion">,
      "category": <string>,
      "message": <string>,
      "explanation": <string>,
      "suggestion": <string>
    }
  ]
}`,
            },
          ],
          temperature: 0.1,
        });

        let raw = response.choices[0].message.content;
        raw = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
        const result = JSON.parse(raw);

        await reviewModel.findByIdAndUpdate(reviewId, {
          $set: {
            score: result.score,
            issues: result.issues,
            status: "completed",
          },
        });

        console.log(`Review ${reviewId} completed with score ${result.score}`);
        channel.ack(message);
        socket.emit("review:completed", {
          userId: review.userId.toString(),
          reviewId,
          score: result.score,
          issues: result.issues,
        });
      } catch (error) {
        console.error("Worker error:", error.message);
        if (reviewId) {
          await reviewModel.findByIdAndUpdate(reviewId, {
            $set: { status: "failed" },
          });
        }
        channel.ack(message);
      }
    },
    { noAck: false },
  );

  console.log("Worker running, waiting for jobs...");
};

start();
