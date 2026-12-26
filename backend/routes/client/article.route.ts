export {};
const router = require("express").Router();
const controller = require("../../controllers/client/article.controller");
router.get("/", controller.get);
router.get("/:slug", controller.getById);
module.exports = router;
