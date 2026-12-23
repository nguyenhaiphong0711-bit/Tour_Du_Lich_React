export {};
const express = require("express");

// Giữ ứng dụng cũ cho kiểm thử và chạy tương thích tại máy.
if(process.env.VERCEL) {
  module.exports = require("./src/vercel-app").default;
} else {
  module.exports = require("./legacy-app");
}
