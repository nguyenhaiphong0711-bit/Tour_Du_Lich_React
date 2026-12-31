export {};
const mongoose = require("mongoose");

const tierChangeSchema = new mongoose.Schema({
  fromKey: { type: String, default: "member", maxlength: 20 },
  toKey: { type: String, required: true, maxlength: 20 },
  spend: { type: Number, required: true, min: 0 },
  source: { type: String, default: "recalculation", maxlength: 40 },
  changedAt: { type: Date, default: Date.now }
}, { _id: false });

const schema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  fullName: { type: String, default: "" },
  phone: { type: String, default: "", index: true },
  reviewOptIn: { type: Boolean, default: false },
  pointsSpent: { type: Number, default: 0, min: 0 },
  loyaltyTier: { type: String, enum: ["member", "silver", "gold", "platinum", "diamond"], default: "member", index: true },
  loyaltyTierSince: { type: Date, default: Date.now },
  loyaltySpend: { type: Number, default: 0, min: 0 },
  loyaltyTierVersion: { type: Number, default: 0, min: 0 },
  loyaltyTierHistory: { type: [tierChangeSchema], default: [] },
  tokenVersion: { type: Number, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model("CustomerAccount", schema);
