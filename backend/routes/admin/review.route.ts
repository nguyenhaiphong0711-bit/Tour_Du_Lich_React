export {};
const router = require("express").Router();
const { checkPermission } = require("../../middlewares/admin/auth.middleware");
const controller = require("../../controllers/admin/review.controller");

router.get("/list", checkPermission("setting-manage"), controller.list);
module.exports = router;
