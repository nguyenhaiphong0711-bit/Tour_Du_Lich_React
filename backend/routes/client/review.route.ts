export {};
const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const controller = require("../../controllers/client/review.controller");
const writeLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  message: { code: "error", message: "Bạn gửi quá nhiều nhận xét. Vui lòng thử lại sau." }
});

router.patch("/item/:id", writeLimit, controller.change);
router.delete("/item/:id", writeLimit, controller.change);
router.get("/:type/:slug", controller.list);
router.post("/:type/:slug", writeLimit, controller.create);
module.exports = router;
