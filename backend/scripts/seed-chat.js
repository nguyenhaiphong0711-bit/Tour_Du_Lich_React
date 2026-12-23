require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");

(async () => {
  if(process.env.NODE_ENV === "production") {
    throw new Error("Không tạo tài khoản demo trong môi trường production.");
  }
  const database = process.env.DATABASE || "";
  if(!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(database) && !process.argv.includes("--allow-remote")) {
    throw new Error("CSDL từ xa cần tham số --allow-remote để tạo tài khoản demo.");
  }
  await mongoose.connect(database, { serverSelectionTimeoutMS: 7000 });
  const email = "staff.demo@tour.example.com";
  const existing = await Account.findOne({ email });
  const role = await Role.findOne({ name: "Nhân viên chat", deleted: false });
  if(existing && (!role || String(existing.role) !== role.id)) {
    throw new Error("Email demo đã thuộc tài khoản khác. Không ghi đè.");
  }
  const password = existing ? "" : process.env.CHAT_DEMO_PASSWORD || crypto.randomBytes(18).toString("base64url");
  if(!existing && password.length < 12) {
    throw new Error("CHAT_DEMO_PASSWORD phải có ít nhất 12 ký tự.");
  }
  const staffRole = role || await Role.create({
    name: "Nhân viên chat",
    description: "Tiếp nhận và trả lời hội thoại được phân công.",
    permissions: ["chat-serve"]
  });
  await Role.updateOne({ _id: staffRole.id }, { $addToSet: { permissions: "chat-serve" } });
  await Role.updateMany({ deleted: false, permissions: "setting-manage" }, {
    $addToSet: { permissions: "chat-serve" }
  });
  if(existing) {
    console.log("Tài khoản demo đã tồn tại. Giữ nguyên mật khẩu.");
    return;
  }
  await Account.create({
    fullName: "Nhân viên tư vấn Demo",
    email,
    password: await bcrypt.hash(password, 12),
    role: staffRole.id,
    status: "active"
  });
  console.log("Đã tạo tài khoản demo. Email:", email);
  console.log("Mật khẩu:", password);
})().catch(error => {
  console.error(error.name === "MongooseServerSelectionError" || error.syscall === "querySrv"
    ? "Không kết nối được MongoDB. Kiểm tra kết nối và quyền truy cập."
    : error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
