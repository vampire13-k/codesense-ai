import app from "./src/app.js";
import dotenv from "dotenv";
import connectDB from "./src/config/db.js";
import { connectRabbitMQ } from "./src/config/rabbitmq.js";

dotenv.config();
const PORT = process.env.PORT || 3000;

connectDB();
connectRabbitMQ();

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
