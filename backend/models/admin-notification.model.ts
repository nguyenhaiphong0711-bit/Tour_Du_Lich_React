export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  eventKey: { type: String, required: true },
  recipientAccountId: { type: String, required: true },
  kind: { type: String, enum: ["created", "paid", "review_care", "complaint_escalated"], required: true },
  orderId: { type: String, default: "" },
  orderCode: { type: String, default: "" },
  reviewCareId: { type: String, default: "", index: true },
  reviewTarget: { type: String, default: "" },
  complaintId: { type: String, default: "", index: true },
  complaintCode: { type: String, default: "" },
  readAt: { type: Date, default: null }
}, { timestamps: true });

schema.index({ recipientAccountId: 1, eventKey: 1 }, { unique: true });
schema.index({ recipientAccountId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model("AdminNotification", schema);
