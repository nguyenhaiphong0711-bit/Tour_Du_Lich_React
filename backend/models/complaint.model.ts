export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  customerId: { type: String, required: true, index: true },
  orderId: { type: String, required: true, index: true },
  sourceReviewCareId: { type: String, default: undefined },
  orderCodeSnapshot: { type: String, default: "", maxlength: 40 },
  customerNameSnapshot: { type: String, default: "", maxlength: 100 },
  customerPhoneSnapshot: { type: String, default: "", maxlength: 30 },
  subject: { type: String, required: true, maxlength: 120 },
  content: { type: String, required: true, maxlength: 3000 },
  status: {
    type: String,
    enum: ["pending", "processing", "resolved", "rejected"],
    default: "pending",
    index: true
  },
  priority: {
    type: String,
    enum: ["low", "normal", "high", "urgent"],
    default: "normal",
    index: true
  },
  assignedTo: { type: String, default: "" },
  dueAt: { type: Date, default: () => new Date(Date.now() + 48 * 60 * 60 * 1000), index: true },
  firstResponseAt: Date,
  resolvedAt: Date,
  isDemo: { type: Boolean, default: false, index: true },
  response: { type: String, default: "", maxlength: 3000 },
  history: [{
    _id: false,
    status: String,
    actor: String,
    response: String,
    at: Date
  }],
  version: { type: Number, default: 0 }
}, { timestamps: true });

schema.index({ customerId: 1, createdAt: -1 });
schema.index({ status: 1, priority: 1, dueAt: 1 });
schema.index({ sourceReviewCareId: 1 }, { unique: true, sparse: true });
module.exports = mongoose.model("Complaint", schema);
