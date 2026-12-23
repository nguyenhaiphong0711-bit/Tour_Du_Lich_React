export {};
const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const chat = require("../../helpers/chat.helper");

const sessionLimit = rateLimit({ windowMs: 60000, limit: 20, message: { code: "error", message: "Vui lòng thử lại sau." } });
const messageLimit = rateLimit({ windowMs: 60000, limit: 60, message: { code: "error", message: "Bạn gửi quá nhanh. Vui lòng thử lại sau." } });

const visitor = async (req, res, next) => {
  const key = (req.get("authorization") || "").replace(/^Bearer /, "");
  const conversation = await chat.findVisitor(key);
  if(!conversation) {
    return res.status(401).json({ code: "error", message: "Phiên chat hết hạn." });
  }
  res.locals.conversation = conversation;
  next();
};

router.post("/session", sessionLimit, async (req, res) => {
  const data = await chat.createVisitor(req.body?.page);
  res.status(201).json({ code: "success", data });
});

router.get("/messages", visitor, async (req, res) => {
  const conversation = res.locals.conversation;
  const messages = await chat.history(conversation.id);
  await require("../../models/chat-conversation.model").updateOne({ _id: conversation.id }, { $set: { unreadVisitor: 0 } });
  res.json({ code: "success", data: { messages } });
});

router.post("/messages", messageLimit, visitor, async (req, res) => {
  const message = await chat.saveMessage(res.locals.conversation, "visitor", "Khách hàng", req.body?.text, req.body?.clientId, req.app.get("chatIo"));
  if(!message) {
    return res.status(400).json({ code: "error", message: "Tin nhắn phải có từ 1 đến 2.000 ký tự." });
  }
  res.json({ code: "success", data: { message } });
});

module.exports = router;
