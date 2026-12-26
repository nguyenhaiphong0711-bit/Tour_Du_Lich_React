export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/departure.controller");
router.use(controller.checkPermission("tour-edit"));
router.get("/list", controller.getList);
router.post("/create", controller.postCreate);
router.patch("/edit/:id", controller.patchEditById);
module.exports = router;
