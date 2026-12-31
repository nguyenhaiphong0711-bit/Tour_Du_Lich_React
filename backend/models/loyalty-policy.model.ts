export {};
const mongoose = require("mongoose");

const changeSchema = new mongoose.Schema({
  actor: { type: String, default: "" },
  changedAt: { type: Date, default: Date.now },
  from: { type: mongoose.Schema.Types.Mixed, required: true },
  to: { type: mongoose.Schema.Types.Mixed, required: true }
}, { _id: false });

const benefitSchema = new mongoose.Schema({
  key: { type: String, required: true, maxlength: 40 },
  label: { type: String, required: true, trim: true, maxlength: 120 },
  financial: { type: Boolean, default: false },
  active: { type: Boolean, default: false }
}, { _id: false });

const tierSchema = new mongoose.Schema({
  key: { type: String, required: true, enum: ["member", "silver", "gold", "platinum", "diamond"] },
  name: { type: String, required: true, trim: true, maxlength: 40 },
  minSpend: { type: Number, required: true, min: 0, max: 1000000000000 },
  multiplier: { type: Number, required: true, min: 1, max: 10 },
  benefits: { type: [benefitSchema], default: [] }
}, { _id: false });

const schema = new mongoose.Schema({
  key: { type: String, default: "default", unique: true, immutable: true },
  active: { type: Boolean, default: true },
  pointsPerVnd: { type: Number, default: 10000, min: 1000, max: 100000000 },
  redemptionPoints: { type: Number, default: 100, min: 10, max: 100000 },
  voucherPercent: { type: Number, default: 5, min: 1, max: 50 },
  voucherMaxDiscount: { type: Number, default: 500000, min: 10000, max: 100000000 },
  voucherValidityDays: { type: Number, default: 30, min: 1, max: 365 },
  tiers: { type: [tierSchema], default: [] },
  history: { type: [changeSchema], default: [] }
}, { timestamps: true });

module.exports = mongoose.model("LoyaltyPolicy", schema);
