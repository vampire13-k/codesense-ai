import mongoose from "mongoose";

const organizationSchema = mongoose.Schema({
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  plan: { type: String, enum: ["free", "team"], default: "free" },
  members: [
    {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      role: {
        type: String,
        enum: ["owner", "admin", "member"],
        default: "member",
      },
      joinedAt: { type: Date, default: Date.now },
    },
  ],
  invites: [
    {
      email: { type: String, required: true },
      token: {
        type: String,
      },
      expiresAt: { type: Date, required: true },
    },
  ],
}, {
    timestamps:true
});

export default mongoose.model('Organization', organizationSchema);
