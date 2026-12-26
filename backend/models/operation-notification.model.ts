export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  recipientAccountId: { type: String, required: true, index: true },
  assignmentId: { type: String, default: "", index: true },
  type: { type: String, required: true },
  title: { type: String, required: true },
  message: { type: String, default: "" },
  readAt: { type: Date, default: null, index: true }
}, { timestamps: true });

schema.index({ recipientAccountId: 1, createdAt: -1 });
module.exports = mongoose.model("OperationNotification", schema);
