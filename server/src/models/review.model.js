import mongoose from "mongoose";

const ReviewSchema = mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: { type: String, enum: ["pr", "manual"], required: true },
    status: {
      type: String,
      enum: ["pending", "processing", "completed", "failed"],
      default: "pending",
      index: true,
    },
    code: { type: String, required: true },
    language: { type: String, required: true },
    score: { type: Number, min: 0, max: 100 },
    issues: [
      {
        line: { type: Number },
        severity: { type: String, enum: ["critical", "warning", "suggestion"] },
        message: { type: String },
        category: { type: String },
        explanation: { type: String },
        suggestion: { type: String },
      },
    ],
    refactoredCode: { type: String },
    errorReason: { type: String },
    prNumber: { type: Number },
    repoUrl: { type: String },
    contentHash: { type: String, index: true },
    correlationId: { type: String, index: true },
    cacheHit: { type: Boolean, default: false },
    processingTimeMs: { type: Number },
    retryCount: { type: Number, default: 0 },
  },
  {
    timestamps: true,
  },
);

ReviewSchema.index({ userId: 1, status: 1, createdAt: -1 });

export default mongoose.model("Review", ReviewSchema);
