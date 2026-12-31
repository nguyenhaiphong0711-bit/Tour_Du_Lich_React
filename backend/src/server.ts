import { readEnvironment } from "./config/env";
import mongoose from "mongoose";
import { createApp } from "./app";
import { attachChat } from "./chat-socket";

const database = require("../config/database.config");
const operations = require("../helpers/operations.helper");
const booking = require("../helpers/booking.helper");

export const start = async () => {
  const env = readEnvironment();
  process.env.TZ = process.env.TZ || "Asia/Ho_Chi_Minh";
  await database.connect();
  const app = createApp();
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  await booking.releaseExpired();
  const server = app.listen(env.PORT, () => {
    console.log(`API đang chạy ở cổng ${env.PORT}`);
  });
  const chatIo = attachChat(server, app);
  let running = false;
  const timer = setInterval(async () => {
    if(running) {
      return;
    }
    running = true;
    try {
      await booking.releaseExpired();
      await require("../helpers/waitlist.helper").processExpiredOffers();
      await operations.processMail();
    } catch(error) {
      console.error("Chưa giải phóng được đơn hết hạn:", error);
    } finally {
      running = false;
    }
  }, 60000);
  timer.unref();
  const stop = () => {
    clearInterval(timer);
    chatIo.close(() => {
      void mongoose.disconnect().then(() => process.exit(0));
    });
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
};

if(require.main === module) {
  start().catch(error => {
    console.error("Không thể khởi động API:", error.message);
    process.exitCode = 1;
    void mongoose.disconnect();
  });
}
