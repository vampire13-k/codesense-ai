import mongoose from "mongoose";

const userSchema = mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    githubId: { type: String },
    avatar: { type: String },
    plan: { type: String, enum: ["free", "pro", "team"], default: "free" },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    growthScore: { type: Number, default: 0 },
    refreshToken:{type:String}
  },
  { timestamps: true },
);

export default mongoose.model("User", userSchema);
