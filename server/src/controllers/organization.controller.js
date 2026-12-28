import Organization from "../models/organization.model.js";
import User from "../models/user.model.js";
import Review from "../models/review.model.js";
import crypto from "crypto";
import { sendMail } from "../utils/sendMail.js";
import {
  getCachedOrgStats,
  setCachedOrgStats,
  invalidateOrgStatsCache,
} from "../services/cache.service.js";
import mongoose from "mongoose";

export const createOrganization = async (req, res) => {
  try {
    const { name, slug } = req.body;

    if (!name || !slug) {
      return res.status(400).json({
        message: "Both name and slug are required",
      });
    }

    const preExistingSlug = await Organization.findOne({ slug });
    if (preExistingSlug) {
      return res.status(409).json({
        message: "Slug is already taken. Please try another.",
      });
    }

    const organization = new Organization({
      name,
      slug,
      ownerId: req.user.userId,
      members: [
        {
          userId: req.user.userId,
          role: "owner",
        },
      ],
    });
    await organization.save();
    return res.status(201).json({
      message: "Organization created successfully",
      organization,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};

export const getUserOrgs = async (req, res) => {
  try {
    const orgs = await Organization.find({
      "members.userId": req.user.userId,
    }).populate("members.userId", "name email avatar");

    return res.status(200).json({ orgs });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const invite = async (req, res) => {
  try {
    const { email } = req.body;
    const { orgId } = req.params;

    const org = await Organization.findById(orgId).populate(
      "members.userId",
      "email",
    );
    if (!org) return res.status(404).json({ message: "Org not found" });

    const requester = org.members.find((m) => {
      const memberId = m.userId?._id ? m.userId._id.toString() : m.userId?.toString();
      return memberId === req.user.userId;
    });
    if (!requester || !["owner", "admin"].includes(requester.role)) {
      return res.status(403).json({ message: "Not authorized to invite members" });
    }

    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!normalizedEmail) {
      return res.status(400).json({ message: "Valid email is required" });
    }

    const alreadyMember = org.members.some(
      (m) => m.userId?.email?.toLowerCase() === normalizedEmail,
    );
    if (alreadyMember) {
      return res.status(409).json({ message: "User is already a member of this organization" });
    }

    const alreadyInvited = org.invites.find(
      (i) => i.email.toLowerCase() === normalizedEmail,
    );
    if (alreadyInvited) {
      return res.status(409).json({ message: "User is already invited" });
    }

    const token = crypto.randomBytes(32).toString("hex");
    org.invites.push({
      email: normalizedEmail,
      token,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    await org.save();

    const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
    await sendMail({
      to: normalizedEmail,
      subject: "Invitation to join Organization on CodeSense AI",
      html: `<p>You have been invited to join <strong>${org.name}</strong> on CodeSense AI.</p>
           <p>Click <a href="${clientUrl}/org/join/${token}">here to accept the invitation</a>.</p>
           <p>This invite link expires in 24 hours.</p>`,
    });

    return res.status(201).json({
      status: true,
      message: "Invitation sent successfully",
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};

export const joinOrg = async (req, res) => {
  try {
    const { token } = req.params;

    const org = await Organization.findOne({ "invites.token": token });
    if (!org) {
      return res.status(404).json({ message: "Invalid or expired invite token" });
    }

    const inviteEntry = org.invites.find((inv) => inv.token === token);
    if (!inviteEntry) {
      return res.status(404).json({ message: "Invite not found" });
    }

    if (new Date(inviteEntry.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ message: "Invite link has expired" });
    }

    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: "User account not found" });
    }

    const alreadyMember = org.members.some(
      (m) => m.userId.toString() === req.user.userId,
    );

    if (!alreadyMember) {
      org.members.push({ userId: req.user.userId, role: "member" });
    }

    org.invites = org.invites.filter((inv) => inv.token !== token);
    await org.save();
    await invalidateOrgStatsCache(org._id);

    return res.status(200).json({
      message: "Successfully joined the organization",
      orgId: org._id,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getOrg = async (req, res) => {
  try {
    const orgId = req.params.id;
    const org = await Organization.findById(orgId).populate(
      "members.userId",
      "name email avatar",
    );
    if (!org) return res.status(404).json({ message: "Org not found" });

    const isMember = org.members.some((m) => {
      const memberId = m.userId._id ? m.userId._id.toString() : m.userId.toString();
      return memberId === req.user.userId;
    });

    if (!isMember) {
      return res.status(403).json({ message: "Not a member of this org" });
    }

    return res.status(200).json({ org });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};

export const getOrgStats = async (req, res) => {
  try {
    const orgId = req.params.id;
    const org = await Organization.findById(orgId).populate(
      "members.userId",
      "name email avatar",
    );
    if (!org) return res.status(404).json({ message: "Org not found" });

    const isMember = org.members.some((m) => {
      const memberId = m.userId._id ? m.userId._id.toString() : m.userId.toString();
      return memberId === req.user.userId;
    });

    if (!isMember) {
      return res.status(403).json({ message: "Not a member of this org" });
    }

    const cached = await getCachedOrgStats(orgId);
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.status(200).json({ memberStats: cached });
    }

    const memberIds = org.members.map(
      (m) => new mongoose.Types.ObjectId(m.userId._id ? m.userId._id : m.userId),
    );

    // Single aggregation query across all members instead of N+1 round-trips
    const aggregated = await Review.aggregate([
      {
        $match: {
          userId: { $in: memberIds },
          status: "completed",
        },
      },
      {
        $group: {
          _id: "$userId",
          avgScore: { $avg: "$score" },
          totalReviews: { $sum: 1 },
        },
      },
    ]);

    const statsByUserId = new Map(
      aggregated.map((row) => [row._id.toString(), row]),
    );

    const memberStats = org.members.map((member) => {
      const uid = (member.userId._id ? member.userId._id : member.userId).toString();
      const row = statsByUserId.get(uid);
      return {
        user: member.userId,
        role: member.role,
        avgScore: row?.avgScore ? parseFloat(row.avgScore.toFixed(1)) : 0,
        totalReviews: row?.totalReviews || 0,
      };
    });

    await setCachedOrgStats(orgId, memberStats);
    res.setHeader("X-Cache", "MISS");
    return res.status(200).json({ memberStats });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};
