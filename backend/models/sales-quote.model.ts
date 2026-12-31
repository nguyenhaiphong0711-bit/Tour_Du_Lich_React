export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  leadId: { type: String, required: true, index: true },
  phone: { type: String, required: true, index: true },
  customerName: { type: String, default: "", maxlength: 80 },
  tourId: { type: String, required: true },
  tourName: { type: String, required: true, maxlength: 160 },
  departureId: { type: String, default: "" },
  departureDate: { type: Date, required: true },
  locationFrom: { type: String, required: true },
  guests: { type: Number, required: true, min: 1, max: 100 },
  unitPrice: { type: Number, required: true, min: 1 },
  total: { type: Number, required: true, min: 1 },
  note: { type: String, default: "", maxlength: 1000 },
  status: { type: String, enum: ["draft", "sent", "accepted", "rejected", "expired", "converting", "converted"], default: "draft", index: true },
  validUntil: { type: Date, required: true },
  createdBy: { type: String, default: "" },
  updatedBy: { type: String, default: "" },
  resultOrderId: { type: String, default: "" },
  version: { type: Number, min: 0, default: 0 }
}, { timestamps: true });

schema.index({ leadId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model("SalesQuote", schema);
