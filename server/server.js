import dotenv from "dotenv";
dotenv.config();
import app from "./src/app.js";
import connectDB from "./src/config/db.js";
import { connectRabbitMQ } from "./src/config/rabbitmq.js";
import { createServer } from "http";
import { initSocket } from "./src/config/socket.js";

const PORT = process.env.PORT || 3000;

connectDB();
connectRabbitMQ();
const httpServer = createServer(app);
const io = initSocket(httpServer);

httpServer.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
