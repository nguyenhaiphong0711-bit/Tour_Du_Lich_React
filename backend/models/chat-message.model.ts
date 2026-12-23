export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  conversation: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  sender: { type: String, enum: ["visitor", "staff"], required: true },
  senderName: { type: String, required: true },
  text: { type: String, required: true, maxlength: 2000 },
  clientId: { type: String, required: true }
}, { timestamps: true });

schema.index({ conversation: 1, sender: 1, clientId: 1 }, { unique: true });
schema.index({ conversation: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model("ChatMessage", schema);
