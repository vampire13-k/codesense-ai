import express from "express";
import {
  createOrganization,
  getOrg,
  getOrgStats,
  getUserOrgs,
  invite,
  joinOrg,
} from "../controllers/organization.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
import {
  validateBody,
  validateOrgCreate,
} from "../middleware/validate.middleware.js";

const organizationRouter = express.Router();

organizationRouter.post(
  "/create",
  authMiddleWare,
  validateBody(validateOrgCreate),
  createOrganization,
);
organizationRouter.get("/my-orgs", authMiddleWare, getUserOrgs);
organizationRouter.post("/join/:token", authMiddleWare, joinOrg);
organizationRouter.get("/:id", authMiddleWare, getOrg);
organizationRouter.post("/:orgId/invite", authMiddleWare, invite);
organizationRouter.get("/:id/stats", authMiddleWare, getOrgStats);

export default organizationRouter;
