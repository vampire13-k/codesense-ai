import Organization from "../models/organization.model.js";
import crypto from "crypto";
import { sendMail } from "../utils/sendMail.js";
import mongoose from "mongoose";
export const createOrganization = async (req, res) => {
  try {
    const name = req.body.name;
    const slug = req.body.slug;

    if (!name || !slug) {
      return res.status(400).json({
        message: "both the fileds are required",
      });
    }

    const preExisitngSlug = await Organization.findOne({
      slug,
    });
    if (preExisitngSlug) {
      return res.status(409).json({
        message: "Slug is already taken.Please try another ",
      });
    }
    const organization = new Organization({
      name: name,
      slug: slug,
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
      message: "Organization is created",
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};

export const invite = async (req, res) => {
  try {
    const email = req.body.email;
    const orgId = req.params.orgId;

    const org = await Organization.findById(orgId);
    if (!org) return res.status(404).json({ message: "Org not found" });

    const requester = org.members.find(
      (m) => m.userId.toString() === req.user.userId,
    );
    if (!requester || !["owner", "admin"].includes(requester.role)) {
      return res.status(403).json({ message: "Not authorized" });
    }
    const alreadyInvited = org.invites.find((i) => i.email === email);
    if (alreadyInvited)
      return res.status(409).json({ message: "Already invited" });

    const token = crypto.randomBytes(32).toString("hex");
    org.invites.push({
      email,
      token,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    await org.save();
    await sendMail({
      to: email,
      subject: "You have been invited to join an organization on CodeSense AI",
      html: `<p>You have been invited to join <strong>${org.name}</strong>.</p>
           <p>Click <a href="http://localhost:5173/org/join/${token}">here</a> to accept the invite.</p>
           <p>This link expires in 24 hours.</p>`,
    });
    return res.status(201).json({
      status: true,
      message: "User successfully joined the organization",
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

    // Find org containing this invite token
    const org = await Organization.findOne({ "invites.token": token });
    if (!org) {
      return res.status(404).json({ message: "Invalid invite token" });
    }

    // Find the specific invite
    const invite = org.invites.find((inv) => inv.token === token);
    if (!invite) {
      return res.status(404).json({ message: "Invite not found" });
    }

    // Check expiry
    if (invite.expiresAt < Date.now()) {
      return res.status(400).json({ message: "Invite link has expired" });
    }

    // Verify email matches
    const user = await User.findById(req.user.userId);
    if (user.email !== invite.email) {
      return res
        .status(403)
        .json({ message: "This invite was sent to a different email" });
    }

    // Add user to org members
    org.members.push({ userId: req.user.userId, role: "member" });

    // Remove used invite
    org.invites = org.invites.filter((inv) => inv.token !== token);

    await org.save();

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

    const isMember = org.members.find(
      (m) => m.userId._id.toString() === req.user.userId,
    );
    if (!isMember)
      return res.status(403).json({ message: "Not a member of this org" });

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
    const org = await Organization.findById(orgId);
    if (!org) return res.status(404).json({ message: "Org not found" });

    const isMember = org.members.find(
      (m) => m.userId._id.toString() === req.user.userId,
    );
    if (!isMember)
      return res.status(403).json({ message: "Not a member of this org" });

    const memberStats = await Promise.all(
      org.members.map(async (member) => {
        const stats = await Review.aggregate([
          {
            $match: {
              userId: new mongoose.Types.ObjectId(member.userId),
              status: "completed",
            },
          },
          {
            $group: {
              _id: null,
              avgScore: { $avg: "$score" },
              totalReviews: { $sum: 1 },
            },
          },
        ]);
        return {
          user: member.userId,
          role: member.role,
          avgScore: stats[0]?.avgScore?.toFixed(1) || 0,
          totalReviews: stats[0]?.totalReviews || 0,
        };
      }),
    );
    return res.status(200).json({ memberStats });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};
