export {};
const nodemailer = require("nodemailer");

module.exports.sendMail = (email, title, content) => {
  const gmailUser = String(process.env.GMAIL_USER || "").trim();
  // Google hiển thị App Password thành bốn nhóm; bỏ khoảng trắng khi đăng nhập SMTP.
  const gmailPass = String(process.env.GMAIL_PASS || "").replace(/\s+/g, "");
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    auth: {
      user: gmailUser,
      pass: gmailPass
    }
  });
  return transporter.sendMail({
    from: gmailUser,
    to: email,
    subject: title,
    html: content
  });
};
