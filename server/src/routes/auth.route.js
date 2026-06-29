import express from "express";
const authRouter = express.Router();

authRouter.post("/register", (req, res) => {
  res.json({ message: "register route works" });
});

export default authRouter;
