export {};
const router = require("express").Router();
const { checkPermission } = require("../../middlewares/admin/auth.middleware");
const controller = require("../../controllers/admin/article.controller");

router.use(checkPermission("setting-manage"));
router.get("/list", controller.list);
router.get("/create", controller.form);
router.get("/edit/:id", controller.form);
router.post("/initialize", controller.initialize);
router.post("/create", controller.save);
router.patch("/edit/:id", controller.save);
router.patch("/delete/:id", controller.remove);

module.exports = router;
