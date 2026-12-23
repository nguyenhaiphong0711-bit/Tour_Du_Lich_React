// Dùng bản CommonJS đã biên dịch để Vercel nhận đúng ứng dụng Express.
const app = require("./dist/src/vercel-app.js").default;

module.exports = app;
