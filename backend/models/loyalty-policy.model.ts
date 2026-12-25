export {};
const mongoose = require("mongoose");

const changeSchema = new mongoose.Schema({
  actor: { type: String, default: "" },
  changedAt: { type: Date, default: Date.now },
  from: { type: mongoose.Schema.Types.Mixed, required: true },
  to: { type: mongoose.Schema.Types.Mixed, required: true }
}, { _id: false });

const schema = new mongoose.Schema({
  key: { type: String, default: "default", unique: true, immutable: true },
  active: { type: Boolean, default: true },
  pointsPerVnd: { type: Number, default: 10000, min: 1000, max: 100000000 },
  redemptionPoints: { type: Number, default: 100, min: 10, max: 100000 },
  voucherPercent: { type: Number, default: 5, min: 1, max: 50 },
  voucherMaxDiscount: { type: Number, default: 500000, min: 10000, max: 100000000 },
  voucherValidityDays: { type: Number, default: 30, min: 1, max: 365 },
  history: { type: [changeSchema], default: [] }
}, { timestamps: true });

module.exports = mongoose.model("LoyaltyPolicy", schema);
