export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  partnerId: { type: String, required: true, index: true },
  tourId: { type: String, required: true },
  reference: { type: String, required: true, unique: true },
  amount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  paid: { type: Number, default: 0, min: 0 },
  dueAt: { type: Date, required: true },
  payments: [{
    _id: false,
    reference: String,
    amount: Number,
    actor: String,
    at: Date
  }],
  createdBy: { type: String, required: true }
}, { timestamps: true });

module.exports = mongoose.model("PartnerPayable", schema);
