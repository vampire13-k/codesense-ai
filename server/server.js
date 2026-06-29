import express from "express";
import dotenv from "dotenv";
import dns from "dns";

dns.setServers(["1.1.1.1", "8.8.8.8"]);
dotenv.config();
import { connectDB } from "./src/config/db.js";
const app = express();
const PORT = process.env.PORT || 3000;

connectDB();
app.get("/", (req, res) => {
  res.send("Hello, World!");
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
