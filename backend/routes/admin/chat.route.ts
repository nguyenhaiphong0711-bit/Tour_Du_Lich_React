const router = require("express").Router();
const controller = require("../../controllers/admin/chat.controller");
router.use(controller.middleware1);
router.post("/heartbeat", controller.postHeartbeat);
router.get("/list", controller.getList);
router.get("/:id/messages", controller.findConversation, controller.getByIdMessages);
router.patch("/:id/close", controller.findConversation, controller.patchByIdClose);
router.post("/:id/messages", controller.rateLimit({ windowMs: 60000, limit: 120 }), controller.findConversation, controller.postByIdMessages);
module.exports = router;
