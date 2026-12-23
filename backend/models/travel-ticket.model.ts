export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  orderId: { type: String, required: true },
  itemIndex: { type: Number, required: true },
  token: { type: String, required: true, unique: true },
  checkedAt: Date,
  checkedBy: String
}, { timestamps: true });
schema.index({ orderId: 1, itemIndex: 1 }, { unique: true });

module.exports = mongoose.model("TravelTicket", schema);
