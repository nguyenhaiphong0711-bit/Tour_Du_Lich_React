export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  accountId: { type: String, default: "" },
  type: { type: String, enum: ["supplier", "hotel", "vehicle", "guide"], required: true },
  name: { type: String, required: true, trim: true },
  contactName: { type: String, default: "" },
  phone: { type: String, default: "" },
  email: { type: String, default: "" },
  address: { type: String, default: "" },
  notes: { type: String, default: "" },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  isDemo: { type: Boolean, default: false, index: true },
  deleted: { type: Boolean, default: false },
  isDemo: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model("Partner", schema);
