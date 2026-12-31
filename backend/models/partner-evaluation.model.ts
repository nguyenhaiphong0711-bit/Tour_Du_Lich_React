const mongoose = require("mongoose");
export {};

const score = {
  type: Number,
  required: true,
  min: 1,
  max: 5,
  validate: {
    validator: Number.isInteger,
    message: "Điểm phải là số nguyên từ 1 đến 5."
  }
};

const schema = new mongoose.Schema({
  assignmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "PartnerAssignment",
    required: true,
    unique: true
  },
  partnerId: { type: String, required: true, index: true },
  partnerNameSnapshot: { type: String, required: true, maxlength: 160 },
  partnerTypeSnapshot: {
    type: String,
    enum: ["supplier", "hotel", "vehicle"],
    required: true
  },
  tourId: { type: String, required: true },
  tourNameSnapshot: { type: String, required: true, maxlength: 160 },
  departureId: { type: String, default: "" },
  serviceSnapshot: { type: String, required: true, maxlength: 160 },
  serviceDateSnapshot: { type: Date, required: true, index: true },
  quality: score,
  timeliness: score,
  cooperation: score,
  value: score,
  note: { type: String, required: true, trim: true, minlength: 5, maxlength: 2000 },
  evaluatedBy: { type: String, required: true },
  version: { type: Number, min: 0, default: 0 },
  isDemo: { type: Boolean, default: false, index: true }
}, { timestamps: true });

schema.index({ partnerId: 1, serviceDateSnapshot: -1 });
schema.index({ createdAt: -1 });

module.exports = mongoose.model("PartnerEvaluation", schema, "partnerevaluations");
