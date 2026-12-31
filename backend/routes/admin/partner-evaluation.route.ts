const router = require("express").Router();
const controller = require("../../controllers/admin/partner-evaluation.controller");

router.get("/", controller.get);
router.post("/", controller.create);
router.patch("/:id", controller.update);

module.exports = router;
