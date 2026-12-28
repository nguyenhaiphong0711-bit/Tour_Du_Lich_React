export {};
const crypto = require("crypto");
const QRCode = require("qrcode");
const loadPdfKit = require("./pdfkit-loader.cjs");
const path = require("path");
const fs = require("fs");
const Ticket = require("../models/travel-ticket.model");

module.exports.issue = async (order, index, session?) => {
  if(order.paymentStatus !== "paid" || order.status === "cancel" || !order.items[index]) {
    throw new Error("Đơn chưa đủ điều kiện cấp vé.");
  }
  return Ticket.findOneAndUpdate({ orderId: order.id, itemIndex: index }, {
    $setOnInsert: { token: crypto.randomBytes(24).toString("hex") }
  }, { upsert: true, new: true, session });
};

module.exports.pdf = async (res, order, index) => {
  const ticket = await module.exports.issue(order, index);
  const item = order.items[index];
  const baseUrl = String(process.env.FRONTEND_URL || process.env.SITE_URL || "https://tourdulichreact-nguyenhaiphong0711-5034.vercel.app").replace(/\/$/, "");
  const qr = await QRCode.toDataURL(baseUrl + "/ticket/" + ticket.token, { margin: 2, width: 240 });
  const PDFDocument = await loadPdfKit();
  const doc = new PDFDocument({ size: "A5", margin: 36 });
  const sourceFont = path.join(__dirname, "../assets/DejaVuSans.ttf");
  const font = [
    sourceFont,
    path.join(__dirname, "assets/DejaVuSans.ttf"),
    path.join(__dirname, "../../assets/DejaVuSans.ttf")
  ].find(file => fs.existsSync(file));
  doc.font(font);
  res.type("application/pdf");
  res.set("Content-Disposition", 'attachment; filename="ticket-' + order.code + "-" + index + '.pdf"');
  doc.pipe(res);
  doc.fontSize(19).text("VÉ DU LỊCH");
  doc.moveDown();
  doc.fontSize(11).text("Mã đơn: " + order.code);
  doc.text("Khách: " + order.fullName);
  doc.text("Tour: " + item.name);
  doc.text("Ngày đi: " + new Date(item.departureDate).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }));
  doc.text("Điểm đón: " + (item.cityName || "Liên hệ điều hành"));
  doc.text("Số khách: " + (item.quantityAdult + item.quantityChildren + item.quantityBaby));
  doc.moveDown();
  doc.image(Buffer.from(qr.split(",")[1], "base64"), { width: 140 });
  doc.text("Xuất trình mã khi lên đoàn.");
  doc.end();
};
