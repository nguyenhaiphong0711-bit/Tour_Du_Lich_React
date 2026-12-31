export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  tourId: { type: String, required: true, index: true },
  departureId: { type: String, default: "" },
  partnerId: { type: String, default: "", index: true },
  accountId: { type: String, default: "", index: true },
  service: { type: String, required: true, trim: true },
  serviceDate: { type: Date, required: true },
  status: { type: String, enum: ["pending", "confirmed", "accepted", "in_progress", "completed", "declined", "cancelled"], default: "pending" },
  notes: { type: String, default: "" },
  isDemo: { type: Boolean, default: false, index: true },
  deleted: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model("PartnerAssignment", schema);
