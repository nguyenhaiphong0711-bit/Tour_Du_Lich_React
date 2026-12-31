export {};
const router = require("express").Router();
const controller = require("../../controllers/client/complaint.controller");
router.use(controller.middleware1);
router.get("/", controller.get);
router.post("/", controller.limits.order, controller.post);
router.post("/:id/reopen", controller.limits.order, controller.reopen);
module.exports = router;
