export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  tourId: { type: String, required: true, index: true },
  departureId: { type: String, default: "", index: true },
  partnerId: { type: String, default: "" },
  title: { type: String, required: true, trim: true },
  planned: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  actual: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  incurredAt: { type: Date, required: true },
  notes: { type: String, default: "" },
  deleted: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model("TourExpense", schema);
