export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  targetType: { type: String, enum: ["tour", "article"], required: true },
  targetId: { type: String, required: true },
  targetTitle: { type: String, required: true },
  categoryId: { type: String, default: "" },
  authorName: { type: String, required: true, maxlength: 80 },
  content: { type: String, required: true, maxlength: 2000 },
  rating: { type: Number, min: 1, max: 5, default: null },
  ownerHash: { type: String, default: "", select: false },
  verifiedOrderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
  verifiedCustomerId: { type: String, index: true, select: false }
}, { timestamps: true });

schema.index({ targetType: 1, targetId: 1, createdAt: -1 });
schema.index({ targetType: 1, categoryId: 1, createdAt: -1 });
schema.index(
  { targetType: 1, targetId: 1, verifiedOrderId: 1 },
  { unique: true, partialFilterExpression: { verifiedOrderId: { $type: "objectId" } } }
);
module.exports = mongoose.model("Review", schema, "reviews");
