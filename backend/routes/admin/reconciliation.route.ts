export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/payment-reconciliation.controller");
router.use(controller.permission);
router.get("/list", controller.getList);
router.post("/:id/resolve", controller.postResolve);
module.exports = router;
