export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/payable.controller");
router.get("/", controller.get);
router.get("/export", controller.getExport);
router.post("/", controller.post);
router.post("/from-expense", controller.postFromExpense);
router.post("/:id/payments", controller.postByIdPayments);
module.exports = router;
