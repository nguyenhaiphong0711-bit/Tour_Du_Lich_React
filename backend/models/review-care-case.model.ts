export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  reviewId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true, index: true },
  orderId: { type: String, required: true, index: true },
  customerId: { type: String, required: true, index: true },
  customerName: { type: String, required: true, maxlength: 80 },
  targetTitle: { type: String, required: true, maxlength: 160 },
  triggerRating: { type: Number, required: true, min: 1, max: 3 },
  reviewRating: { type: Number, required: true, min: 1, max: 5 },
  reviewContent: { type: String, required: true, maxlength: 2000 },
  status: {
    type: String,
    enum: ["new", "watch", "in_progress", "resolved", "closed"],
    default: "new",
    index: true
  },
  priority: {
    type: String,
    enum: ["low", "normal", "high", "urgent"],
    default: "normal",
    index: true
  },
  assignedTo: { type: String, default: "", index: true },
  dueAt: { type: Date, default: null, index: true },
  resolution: { type: String, default: "", maxlength: 2000 },
  complaintId: { type: String, default: "", index: true },
  history: [{
    _id: false,
    action: { type: String, required: true, maxlength: 40 },
    actor: { type: String, default: "system", maxlength: 80 },
    note: { type: String, default: "", maxlength: 1000 },
    contactChannel: { type: String, default: "", maxlength: 20 },
    contactOutcome: { type: String, default: "", maxlength: 30 },
    at: { type: Date, default: Date.now }
  }],
  version: { type: Number, default: 0 },
  isDemo: { type: Boolean, default: false, index: true }
}, { timestamps: true });

schema.index({ status: 1, priority: -1, dueAt: 1, createdAt: -1 });
schema.index({ customerId: 1, createdAt: -1 });

module.exports = mongoose.model("ReviewCareCase", schema, "reviewcarecases");
