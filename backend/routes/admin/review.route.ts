export {};
const router = require("express").Router();
const { checkPermission } = require("../../middlewares/admin/auth.middleware");
const controller = require("../../controllers/admin/review.controller");

router.get("/list", checkPermission("setting-manage"), controller.list);
router.get("/invitations/report", checkPermission("setting-manage"), controller.getInvitationReport);
router.get("/invitations", checkPermission("setting-manage"), controller.listInvitations);
router.post("/invitations/:id/retry", checkPermission("setting-manage"), controller.retryInvitation);
module.exports = router;
