export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  partnerId: { type: String, required: true, index: true },
  code: { type: String, required: true, trim: true, uppercase: true },
  name: { type: String, required: true, trim: true },
  category: {
    type: String,
    enum: ["hotel", "vehicle", "restaurant", "guide", "ticket", "insurance", "other"],
    required: true
  },
  unit: {
    type: String,
    enum: ["person", "room-night", "vehicle-day", "meal", "ticket", "package"],
    required: true
  },
  unitPrice: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  capacity: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  validFrom: { type: Date, required: true },
  validUntil: { type: Date, required: true },
  cancellationPolicy: { type: String, default: "", trim: true, maxlength: 2000 },
  notes: { type: String, default: "", trim: true, maxlength: 2000 },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  deleted: { type: Boolean, default: false },
  isDemo: { type: Boolean, default: false },
  createdBy: { type: String, default: "" },
  updatedBy: { type: String, default: "" }
}, { timestamps: true });

schema.index({ partnerId: 1, code: 1 }, { unique: true });
schema.index({ category: 1, status: 1, validFrom: 1, validUntil: 1 });

module.exports = mongoose.model("PartnerService", schema);
