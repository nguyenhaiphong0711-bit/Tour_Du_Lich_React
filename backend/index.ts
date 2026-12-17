export {};
require("dotenv")
  .config();
process.env.TZ = process.env.TZ || "Asia/Ho_Chi_Minh";
const databaseConfig = require("./config/database.config");
const mongoose = require("mongoose");

const start = async () => {
  if(!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET chưa được cấu hình hoặc ngắn hơn 32 ký tự. Trên Render, vào Environment để đặt JWT_SECRET rồi Save and deploy; file .env ở máy local không tự được đưa lên Render.");
  }
  console.log("Đang kết nối MongoDB...");
  await databaseConfig.connect();
  const app = require("./app");
  console.log("Đang khởi tạo chỉ mục dữ liệu...");
  await Promise.all(Object.values(mongoose.models)
    .map((model: { init: () => Promise<unknown> }) => model.init()));
  const bookingHelper = require("./helpers/booking.helper");
  console.log("Đang kiểm tra đơn hết hạn...");
  await bookingHelper.releaseExpired();
  const server = app.listen(process.env.PORT || 5000, () => console.log(
    `Website đang chạy ở cổng ${process.env.PORT || 5000}`));
  let running = false;
  const timer = setInterval(async () => {
    if(running) {
      return;
    }
    running = true;
    try {
      await bookingHelper.releaseExpired();
    } catch (error) {
      console.error("Chưa giải phóng được đơn hết hạn:", error.message);
    } finally {
      running = false;
    }
  }, 60000);
  timer.unref();
  const stop = () => {
    clearInterval(timer);
    server.close(() => mongoose.disconnect()
      .then(() => process.exit(0)));
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
};
if(require.main === module) {
  start()
    .catch(error => {
      console.error("Không thể khởi động:", error.message);
      process.exitCode = 1;
      mongoose.disconnect();
    });
}
module.exports = {
  start
};
