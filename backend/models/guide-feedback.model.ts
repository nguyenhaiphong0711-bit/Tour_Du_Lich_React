export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  customerId: { type: String, required: true, index: true },
  customerNameSnapshot: { type: String, required: true, maxlength: 80 },
  orderId: { type: mongoose.Schema.Types.ObjectId, required: true },
  guidePartnerId: { type: String, required: true },
  guideNameSnapshot: { type: String, required: true, maxlength: 160 },
  tourId: { type: String, required: true },
  tourNameSnapshot: { type: String, required: true, maxlength: 160 },
  departureDateSnapshot: { type: Date, default: null },
  rating: { type: Number, required: true, min: 1, max: 5 },
  punctuality: { type: Number, required: true, min: 1, max: 5 },
  communication: { type: Number, required: true, min: 1, max: 5 },
  professionalism: { type: Number, required: true, min: 1, max: 5 },
  safety: { type: Number, required: true, min: 1, max: 5 },
  content: { type: String, required: true, trim: true, maxlength: 1500 },
  status: {
    type: String,
    enum: ["published", "under_review", "hidden"],
    default: "published",
    index: true
  },
  adminResponse: { type: String, default: "", maxlength: 1000 },
  respondedBy: { type: String, default: "" },
  respondedAt: Date,
  version: { type: Number, min: 0, default: 0 },
  isDemo: { type: Boolean, default: false, index: true }
}, { timestamps: true });

schema.index({ customerId: 1, orderId: 1, guidePartnerId: 1 }, { unique: true });
schema.index({ guidePartnerId: 1, status: 1, createdAt: -1 });
schema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model("GuideFeedback", schema, "guidefeedbacks");
