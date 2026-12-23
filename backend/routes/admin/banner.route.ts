export {};
const router = require("express").Router();
const { checkPermission } = require("../../middlewares/admin/auth.middleware");
const controller = require("../../controllers/admin/banner.controller");

router.use(checkPermission("setting-manage"));
router.get("/list", controller.list);
router.post("/initialize", controller.initialize);
router.post("/create", controller.save);
router.patch("/edit/:id", controller.save);
router.patch("/delete/:id", controller.remove);

module.exports = router;
