export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  placement: { type: String, enum: ["horizontal", "vertical"], required: true },
  image: { type: String, required: true },
  source: { type: String, enum: ["tour", "category", "upload"], required: true },
  sourceId: { type: String, default: "" },
  target: { type: String, enum: ["tour", "category", "promotion"], required: true },
  imageIndex: { type: Number, min: 0, default: 0 },
  targetId: { type: String, default: "" },
  href: { type: String, default: "" },
  position: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ["active", "inactive"], default: "inactive" },
  deleted: { type: Boolean, default: false },
  createdBy: String,
  updatedBy: String
}, { timestamps: true });

schema.index({ deleted: 1, status: 1, placement: 1, position: 1 });
module.exports = mongoose.model("Banner", schema, "banners");
