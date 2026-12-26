export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/contract.controller");
router.get("/", controller.get);
router.post("/", controller.post);
router.patch("/:id", controller.patchById);
router.get("/:id/pdf", controller.getByIdPdf);
module.exports = router;
