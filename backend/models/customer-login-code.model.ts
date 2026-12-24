export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  hash: { type: String, required: true },
  purpose: { type: String, enum: ["signin", "signup"], default: "signin" },
  fullName: { type: String, default: "" },
  phone: { type: String, default: "" },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  attempts: { type: Number, default: 0 }
});

module.exports = mongoose.model("CustomerLoginCode", schema);
