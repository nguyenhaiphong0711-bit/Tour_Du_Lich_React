export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/travel.controller");
router.use(controller.middleware1);
router.get("/list", controller.getList);
router.post("/installments/:id", controller.postInstallmentsById);
router.post("/:id/decision", controller.postByIdDecision);
module.exports = router;
