export {};
const router = require("express").Router();
const controller = require("../../controllers/client/customer.controller");
const reviewController = require("../../controllers/client/verified-review.controller");
const waitlistController = require("../../controllers/client/waitlist.controller");
const guideFeedbackController = require("../../controllers/client/guide-feedback.controller");
const { rateLimit } = require("express-rate-limit");
const reviewWriteLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: { code: "error", message: "Bạn gửi quá nhiều đánh giá. Vui lòng thử lại sau." }
});
router.post("/code", controller.limits.otp, controller.postCode);
router.post("/verify", controller.limits.login, controller.postVerify);
router.post("/logout", controller.postLogout);
router.get("/reward-policy", controller.getRewardPolicy);
router.use(controller.middleware1);
router.get("/reviews/:slug/eligibility", reviewController.getEligibility);
router.post("/reviews/:slug", reviewWriteLimit, reviewController.create);
router.patch("/reviews/:id", reviewWriteLimit, reviewController.change);
router.delete("/reviews/:id", reviewWriteLimit, reviewController.change);
router.get("/me", controller.getMe);
router.get("/payments", controller.getPayments);
router.get("/payments/:id/receipt.pdf", controller.getPaymentReceiptPdf);
router.get("/orders", controller.getOrders);
router.get("/waitlist", waitlistController.get);
router.post("/waitlist", waitlistController.post);
router.patch("/waitlist/:id/cancel", waitlistController.cancel);
router.post("/waitlist/:id/confirm", waitlistController.confirm);
router.get("/guide-reviews", guideFeedbackController.get);
router.post("/guide-reviews", reviewWriteLimit, guideFeedbackController.create);
router.patch("/guide-reviews/:id", reviewWriteLimit, guideFeedbackController.patchById);
router.patch("/review-preference", controller.patchReviewPreference);
router.patch("/profile", controller.patchProfile);
router.post("/campaign-coupons/:id/claim", controller.postCampaignCouponsByIdClaim);
router.post("/voucher", controller.postVoucher);
module.exports = router;
