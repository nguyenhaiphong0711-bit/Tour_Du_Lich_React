export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/complaint.controller");
router.get("/", controller.get);
router.post("/:id/escalate", controller.escalateById);
router.patch("/:id", controller.patchById);
module.exports = router;
