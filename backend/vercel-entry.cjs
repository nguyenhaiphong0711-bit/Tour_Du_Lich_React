// Dùng bản CommonJS đã biên dịch để Vercel nhận đúng ứng dụng Express.
const app = require("./dist/vercel-bundle.cjs").default;

module.exports = app;
