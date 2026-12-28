import express from "express";
import {
  checkHealth,
  checkLiveness,
  checkReadiness,
} from "../controllers/health.controller.js";

const healthRouter = express.Router();

healthRouter.get("/", checkHealth);
healthRouter.get("/live", checkLiveness);
healthRouter.get("/ready", checkReadiness);

export default healthRouter;
