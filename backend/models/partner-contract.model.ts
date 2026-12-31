export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  partnerId: { type: String, required: true, index: true },
  contractNo: { type: String, required: true, trim: true, uppercase: true, unique: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  signedAt: { type: Date, default: null },
  validFrom: { type: Date, required: true },
  validUntil: { type: Date, required: true },
  paymentTerms: { type: String, default: "", trim: true, maxlength: 2000 },
  cancellationTerms: { type: String, default: "", trim: true, maxlength: 2000 },
  notes: { type: String, default: "", trim: true, maxlength: 2000 },
  status: { type: String, enum: ["draft", "active", "terminated"], default: "draft" },
  deleted: { type: Boolean, default: false },
  isDemo: { type: Boolean, default: false },
  createdBy: { type: String, required: true },
  updatedBy: { type: String, default: "" }
}, { timestamps: true });

schema.index({ validUntil: 1, status: 1 });

module.exports = mongoose.model("PartnerContract", schema);
