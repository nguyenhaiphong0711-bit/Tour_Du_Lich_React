export {};
const router = require("express").Router();
const controller = require("../../controllers/client/chat.controller");
router.post("/session", controller.sessionLimit, controller.postSession);
router.get("/messages", controller.visitor, controller.getMessages);
router.post("/messages", controller.messageLimit, controller.visitor, controller.postMessages);
module.exports = router;
