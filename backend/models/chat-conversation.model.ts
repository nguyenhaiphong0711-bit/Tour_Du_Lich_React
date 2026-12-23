export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  visitorHash: { type: String, required: true, unique: true, select: false },
  page: { type: String, default: "/" },
  lastMessage: { type: String, default: "" },
  lastMessageAt: { type: Date, default: Date.now, index: true },
  unreadStaff: { type: Number, default: 0 },
  unreadVisitor: { type: Number, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model("ChatConversation", schema);
