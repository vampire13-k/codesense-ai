import express from "express";
import authRouter from "./routes/auth.route.js";

const app = express();
app.use(express.json());   //express.json() is used to parse incoming JSON request bodies and make them available in req.body.

app.use("/api/auth", authRouter);


export default app;