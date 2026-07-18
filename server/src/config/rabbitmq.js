import amqp from "amqplib";

let channel = null;
let REVIEW_QUEUE = "review_queue";
export default REVIEW_QUEUE;
export const connectRabbitMQ = async () => {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL);
      channel = await conn.createChannel();
      await channel.assertQueue(REVIEW_QUEUE, { durable: true });
    console.log("RabbitMQ connected");
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
};

export const getChannel = () => {
  if (!channel) throw new Error("RabbitMQ not connected yet");
  return channel;
};
