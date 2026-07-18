import amqp from "amqplib";

let channel = null;
let queueName = "review_Code"
export const connectRabbitMQ = async () => {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL);
      channel = await conn.createChannel();
      await channel.assertQueue(queueName,{durable:true})
    console.log("RabbitMQ connected");
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
};

export const getChannels = () => {
  if (!channel) throw new Error("RabbitMQ not connected yet");
  return channel;
};
