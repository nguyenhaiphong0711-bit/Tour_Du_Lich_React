export {};

const mongoose = require("mongoose");
const { rateLimit } = require("express-rate-limit");
const Conversation = require("../../models/chat-conversation.model");
const chat = require("../../helpers/chat.helper");
const { contextDto } = require("../../src/helpers/dto");







const findConversation = async (req, res, next) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy cuộc trò chuyện." });
  }
  const conversation = await Conversation.findById(req.params.id);
  if(!conversation) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy cuộc trò chuyện." });
  }
  if(!req.permissions.includes("setting-manage") && String(conversation.assignedTo) !== String(req.account._id)) {
    return res.status(403).json({ code: "error", message: "Hội thoại chưa được giao cho bạn." });
  }
  res.locals.conversation = conversation;
  next();
};

const defineHandler = (handler: (req: TourRequest, res: TourResponse, next: any) => any) => handler;

module.exports.middleware1 = defineHandler((req, res, next) => {
  if(!req.permissions.includes("chat-serve") && !req.permissions.includes("setting-manage")) {
    return res.status(403).json({ code: "error", message: "Bạn không có quyền chat." });
  }
  next();
});

module.exports.postHeartbeat = defineHandler(async (req, res) => {
  if(process.env.VERCEL) {
    await require("../../helpers/chat-presence.helper").heartbeat(req.account.id);
  }
  res.json({ code: "success" });
});

module.exports.getList = defineHandler(async (req, res) => {
  const filter = req.permissions.includes("setting-manage") ? {} : { assignedTo: req.account._id };
  const conversations = await Conversation.find(filter)
    .sort({ lastMessageAt: -1, _id: -1 })
    .limit(200);
  const ids = conversations.map(item => item.assignedTo).filter(Boolean);
  const accounts = await require("../../models/account-admin.model").find({ _id: { $in: ids } })
    .select("fullName");
  const names = new Map(accounts.map(item => [String(item.id), item.fullName]));
  res.json({ code: "success", data: {
    ...contextDto(res.locals), conversations: conversations.map(item => ({
      ...chat.conversationDto(item),
      assignedName: names.get(String(item.assignedTo)) || ""
    }))
  } });
});

module.exports.getByIdMessages = defineHandler(async (req, res) => {
  const conversation = res.locals.conversation;
  const messages = await chat.history(conversation.id);
  await Conversation.updateOne({ _id: conversation.id }, { $set: { unreadStaff: 0 } });
  res.json({ code: "success", data: { messages } });
});

module.exports.patchByIdClose = defineHandler(async (req, res) => {
  await Conversation.updateOne({ _id: res.locals.conversation.id }, { $set: { status: "closed" } });
  const io = req.app.get("chatIo");
  if(io) {
    io.to("chat:agents").emit("chat:assignments");
  }
  res.json({ code: "success" });
});

module.exports.postByIdMessages = defineHandler(async (req, res) => {
  if(res.locals.conversation.status === "closed") {
    return res.status(409).json({ code: "error", message: "Hội thoại đã kết thúc." });
  }
  const message = await chat.saveMessage(res.locals.conversation, "staff", req.account.fullName || "Nhân viên",
    req.body?.text, req.body?.clientId, req.app.get("chatIo"));
  if(!message) {
    return res.status(400).json({ code: "error", message: "Tin nhắn phải có từ 1 đến 2.000 ký tự." });
  }
  res.json({ code: "success", data: { message } });
});
module.exports.findConversation = findConversation;
module.exports.rateLimit = rateLimit;
