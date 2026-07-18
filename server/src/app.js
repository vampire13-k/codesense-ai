import express from "express";
import authRouter from "./routes/auth.route.js";
import Reviewrouter from "./routes/review.route.js";
import { errorMiddleware } from "./middleware/error.middleware.js";

const app = express();
app.use(express.json()); //express.json() is used to parse incoming JSON request bodies and make them available in req.body.

app.use("/api/auth", authRouter);
app.use("/api/review", Reviewrouter);

app.use(errorMiddleware);
export default app;
