export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  fullName: { type: String, default: "" },
  phone: { type: String, default: "", index: true },
  reviewOptIn: { type: Boolean, default: false },
  pointsSpent: { type: Number, default: 0, min: 0 },
  tokenVersion: { type: Number, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model("CustomerAccount", schema);
