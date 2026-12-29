export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/departure-operations.controller");

router.use(controller.financePermission);
router.get("/list", controller.getSettlementList);
router.get("/:id", controller.getSettlement);
router.post("/:id", controller.postSettlement);
router.get("/:id/export", controller.getSettlementExport);

module.exports = router;
