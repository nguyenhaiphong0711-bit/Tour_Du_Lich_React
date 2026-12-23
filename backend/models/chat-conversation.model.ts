export {};
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  visitorHash: { type: String, required: true, unique: true, select: false },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
  status: { type: String, enum: ["open", "closed"], default: "open", index: true },
  page: { type: String, default: "/" },
  lastMessage: { type: String, default: "" },
  lastMessageAt: { type: Date, default: Date.now, index: true },
  unreadStaff: { type: Number, default: 0 },
  unreadVisitor: { type: Number, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model("ChatConversation", schema);
