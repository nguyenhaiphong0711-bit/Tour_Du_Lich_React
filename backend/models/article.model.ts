export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  slug: { type: String, required: true, unique: true },
  summary: { type: String, required: true, maxlength: 500 },
  image: { type: String, required: true },
  content: { type: String, required: true },
  status: { type: String, enum: ["active", "inactive"], default: "inactive" },
  deleted: { type: Boolean, default: false },
  createdBy: String,
  updatedBy: String
}, { timestamps: true });

schema.index({ deleted: 1, status: 1, createdAt: -1 });
module.exports = mongoose.model("Article", schema, "articles");
