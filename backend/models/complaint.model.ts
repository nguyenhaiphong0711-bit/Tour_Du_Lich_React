export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  customerId: { type: String, required: true, index: true },
  orderId: { type: String, required: true, index: true },
  code: { type: String, default: undefined },
  sourceReviewCareId: { type: String, default: undefined },
  category: {
    type: String,
    enum: ["hotel", "transport", "service", "guide", "itinerary", "other"],
    default: "other",
    index: true
  },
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
    enum: ["low", "normal", "medium", "high", "urgent"],
    default: "medium",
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
    action: { type: String, default: "" },
    response: String,
    at: Date
  }],
  internalNotes: [{
    _id: false,
    actor: { type: String, required: true },
    note: { type: String, required: true, maxlength: 1000 },
    at: { type: Date, default: Date.now }
  }],
  escalatedTo: { type: String, default: "", index: true },
  escalatedBy: { type: String, default: "" },
  escalationReason: { type: String, default: "", maxlength: 1000 },
  escalatedAt: Date,
  version: { type: Number, default: 0 }
}, { timestamps: true });

schema.index({ customerId: 1, createdAt: -1 });
schema.index({ status: 1, priority: 1, dueAt: 1 });
schema.index({ code: 1 }, { unique: true, sparse: true });
schema.index({ sourceReviewCareId: 1 }, { unique: true, sparse: true });
module.exports = mongoose.model("Complaint", schema);
