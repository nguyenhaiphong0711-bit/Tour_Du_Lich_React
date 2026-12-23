export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  customerId: { type: String, required: true, index: true },
  key: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  readAt: Date
}, { timestamps: true });

module.exports = mongoose.model("CustomerNotice", schema);
