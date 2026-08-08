import express from "express";
import {
  createOrganization,
  getOrg,
  getOrgStats,
  invite,
  joinOrg,
} from "../controllers/organization.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
const organizationRouter = express.Router();

// specific first
organizationRouter.post("/create", authMiddleWare, createOrganization);
organizationRouter.post("/join/:token", authMiddleWare, joinOrg);
// dynamic last
organizationRouter.get("/:id", authMiddleWare, getOrg);
organizationRouter.post("/:orgId/invite", authMiddleWare, invite);
organizationRouter.get("/:id/stats", authMiddleWare, getOrgStats);
export default organizationRouter;
