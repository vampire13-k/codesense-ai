import express from "express";
import { authcontroller, login } from "../controllers/auth.controller.js";
import { authMiddleWare } from "../middleware/auth.middleware.js";
const authRouter = express.Router();


authRouter.post("/register", authcontroller);
authRouter.post("/login", login);
authRouter.post("/me", authMiddleWare, (req, res) => {
    res.json({ message: "protected route works", user: req.user });
});

export default authRouter;
