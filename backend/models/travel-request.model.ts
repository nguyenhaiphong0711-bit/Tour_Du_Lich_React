export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  customerId: { type: String, required: true, index: true },
  orderId: { type: String, default: "" },
  kind: { type: String, enum: ["cancel", "reschedule", "quote"], required: true },
  status: { type: String, enum: ["pending", "quoted", "approved", "rejected", "booked"], default: "pending" },
  reason: { type: String, required: true },
  itemIndex: { type: Number, default: 0 },
  departureId: { type: String, default: "" },
  guests: { type: Number, default: 1 },
  tourId: { type: String, default: "" },
  locationFrom: { type: String, default: "" },
  amount: { type: Number, default: 0 },
  itinerary: { type: String, default: "" },
  note: { type: String, default: "" },
  resultOrderId: { type: String, default: "" },
  updatedBy: { type: String, default: "" }
}, { timestamps: true });

module.exports = mongoose.model("TravelRequest", schema);
