export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/finance-report.controller");

router.use(controller.financePermission);
router.get("/list", controller.getList);
router.get("/export", controller.getExport);

module.exports = router;
