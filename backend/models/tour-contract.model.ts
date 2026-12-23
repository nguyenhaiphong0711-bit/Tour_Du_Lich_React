export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  code: { type: String, required: true, unique: true },
  customerName: { type: String, required: true },
  phone: { type: String, required: true },
  items: [{ _id: false, name: String, departureDate: Date, guests: Number }],
  total: { type: Number, required: true },
  terms: { type: String, required: true, maxlength: 10000 },
  status: { type: String, enum: ["draft", "final"], default: "draft" },
  createdBy: { type: String, required: true },
  finalizedAt: Date
}, { timestamps: true });

module.exports = mongoose.model("TourContract", schema);
