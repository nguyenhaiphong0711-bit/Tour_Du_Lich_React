export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/guide-feedback.controller");
router.use(controller.middleware1);
router.get("/", controller.get);
router.patch("/:id", controller.patchById);
module.exports = router;
