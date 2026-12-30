export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/waitlist.controller");
router.get("/", controller.get);
router.patch("/:id", controller.patchById);
module.exports = router;
