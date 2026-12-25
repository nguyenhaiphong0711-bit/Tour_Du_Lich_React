export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  customerId: { type: String, required: true, index: true },
  percent: { type: Number, required: true },
  pointsCost: { type: Number, min: 0, default: 100 },
  maxDiscount: { type: Number, required: true },
  expiresAt: { type: Date, required: true },
  usedOrderId: { type: String, default: "" },
  reservedOrderId: { type: String, default: "", index: true }
}, { timestamps: true });

module.exports = mongoose.model("CustomerVoucher", schema);
