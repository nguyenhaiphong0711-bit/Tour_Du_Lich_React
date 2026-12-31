export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/payable-approval.controller");

router.use(controller.financePermission);
router.get("/list", controller.getList);
router.post("/:payableId/requests/:requestId/approve", controller.approve);
router.post("/:payableId/requests/:requestId/reject", controller.reject);

module.exports = router;
