export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/guide.controller");
router.use(controller.middleware1);
router.get("/list", controller.getList);
router.post("/check-in", controller.postCheckIn);
module.exports = router;
