export {};
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const Conversation = require("../models/chat-conversation.model");
const Message = require("../models/chat-message.model");
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const mongoose = require("mongoose");

const hashKey = (key) => crypto.createHash("sha256").update(key).digest("hex");

module.exports.findVisitor = async (key) => {
  if(typeof key !== "string" || !/^[a-f0-9]{64}$/.test(key)) {
    return null;
  }
  return Conversation.findOne({ visitorHash: hashKey(key) });
};

module.exports.createVisitor = async (page) => {
  const visitorKey = crypto.randomBytes(32).toString("hex");
  const conversation = await Conversation.create({
    visitorHash: hashKey(visitorKey),
    page: typeof page === "string" && /^\/(?!\/)[^?#\s]{0,250}$/.test(page) ? page : "/"
  });
  return { visitorKey, conversationId: conversation.id };
};

module.exports.staffFromToken = async (token, permissions = ["chat-serve", "setting-manage"]) => {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if(decoded.purpose && decoded.purpose !== "login") {
      return null;
    }
    const account = await Account.findOne({
      _id: decoded.id, email: decoded.email, status: "active", deleted: false
    });
    if(!account || (decoded.tokenVersion || 0) !== (account.tokenVersion || 0) || !mongoose.isValidObjectId(account.role)) {
      return null;
    }
    const role = await Role.findOne({ _id: account.role, deleted: false });
    if(!permissions.some(permission => role?.permissions?.includes(permission))) {
      return null;
    }
    account.chatSupervisor = role.permissions.includes("setting-manage");
    return account;
  } catch {
    return null;
  }
};

module.exports.messageDto = (message) => ({
  id: message.id,
  conversationId: String(message.conversation),
  sender: message.sender,
  senderName: message.senderName,
  text: message.text,
  createdAt: message.createdAt
});

module.exports.conversationDto = (conversation) => ({
  id: conversation.id,
  status: conversation.status || "open",
  assignedTo: conversation.assignedTo ? String(conversation.assignedTo) : null,
  page: conversation.page,
  lastMessage: conversation.lastMessage,
  lastMessageAt: conversation.lastMessageAt,
  unreadStaff: conversation.unreadStaff,
  unreadVisitor: conversation.unreadVisitor
});

module.exports.history = async (id) => {
  const messages = await Message.find({ conversation: id })
    .sort({ createdAt: -1, _id: -1 })
    .limit(200);
  return messages.reverse().map(module.exports.messageDto);
};

module.exports.saveMessage = async (conversation, sender, senderName, text, clientId, io) => {
  if(typeof text !== "string" || !text.trim() || text.trim().length > 2000 ||
    typeof clientId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(clientId)) {
    return null;
  }
  let message;
  try {
    message = await Message.create({
      conversation: conversation.id, sender, senderName, text: text.trim(), clientId
    });
  } catch(error) {
    if(error.code !== 11000) {
      throw error;
    }
    message = await Message.findOne({ conversation: conversation.id, sender, clientId });
    return module.exports.messageDto(message);
  }
  const counter = sender === "visitor" ? "unreadStaff" : "unreadVisitor";
  await Conversation.updateOne({ _id: conversation.id }, {
    $set: {
      lastMessage: message.text,
      lastMessageAt: message.createdAt,
      ...(sender === "visitor" && conversation.status === "closed" ? { status: "open", assignedTo: null } : {})
    },
    $inc: { [counter]: 1 }
  });
  if(process.env.VERCEL) {
    await require("./chat-presence.helper").dispatch();
  }
  const dto = module.exports.messageDto(message);
  if(io) {
    await require("./chat-routing.helper").dispatch(io);
    const current = await Conversation.findById(conversation.id);
    let audience = io.to("visitor:" + conversation.id).to("chat:supervisors");
    if(current?.assignedTo) {
      audience = audience.to("chat:agent:" + String(current.assignedTo));
    }
    audience.emit("chat:message", dto);
    io.to("chat:agents").emit("chat:assignments");
  }
  return dto;
};
