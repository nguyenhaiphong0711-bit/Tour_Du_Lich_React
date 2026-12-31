export {};
const router = require("express").Router();
const { checkPermission, checkAnyPermission } = require("../../middlewares/admin/auth.middleware");
const controller = require("../../controllers/admin/review.controller");
const careController = require("../../controllers/admin/review-care.controller");

router.get("/list", checkPermission("setting-manage"), controller.list);
router.get("/invitations/report", checkPermission("setting-manage"), controller.getInvitationReport);
router.get("/invitations", checkPermission("setting-manage"), controller.listInvitations);
router.post("/invitations/:id/retry", checkPermission("setting-manage"), controller.retryInvitation);
router.get("/care", checkAnyPermission("operations-manage", "setting-manage"), careController.get);
router.patch("/care/:id", checkAnyPermission("operations-manage", "setting-manage"), careController.patchById);
router.post("/care/:id/complaint", checkAnyPermission("operations-manage", "setting-manage"), careController.convertToComplaint);
module.exports = router;
