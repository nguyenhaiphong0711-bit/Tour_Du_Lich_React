export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  value: { type: Number, min: 0, default: 0 }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model("ComplaintSequence", schema);
