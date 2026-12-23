export {};
const router = require("express").Router();
const mongoose = require("mongoose");
const { rateLimit } = require("express-rate-limit");
const { checkPermission } = require("../../middlewares/admin/auth.middleware");
const Conversation = require("../../models/chat-conversation.model");
const chat = require("../../helpers/chat.helper");
const { contextDto } = require("../../src/helpers/dto");

router.use(checkPermission("setting-manage"));

router.get("/list", async (req, res) => {
  const conversations = await Conversation.find({})
    .sort({ lastMessageAt: -1, _id: -1 })
    .limit(200);
  res.json({ code: "success", data: {
    ...contextDto(res.locals), conversations: conversations.map(chat.conversationDto)
  } });
});

const findConversation = async (req, res, next) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy cuộc trò chuyện." });
  }
  const conversation = await Conversation.findById(req.params.id);
  if(!conversation) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy cuộc trò chuyện." });
  }
  res.locals.conversation = conversation;
  next();
};

router.get("/:id/messages", findConversation, async (req, res) => {
  const conversation = res.locals.conversation;
  const messages = await chat.history(conversation.id);
  await Conversation.updateOne({ _id: conversation.id }, { $set: { unreadStaff: 0 } });
  res.json({ code: "success", data: { messages } });
});

router.post("/:id/messages", rateLimit({ windowMs: 60000, limit: 120 }), findConversation, async (req, res) => {
  const message = await chat.saveMessage(res.locals.conversation, "staff", req.account.fullName || "Nhân viên",
    req.body?.text, req.body?.clientId, req.app.get("chatIo"));
  if(!message) {
    return res.status(400).json({ code: "error", message: "Tin nhắn phải có từ 1 đến 2.000 ký tự." });
  }
  res.json({ code: "success", data: { message } });
});

module.exports = router;
