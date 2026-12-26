export {};
const responseHelper = require("../../helpers/response.helper");
const router = require("express")
  .Router();
const accountRoutes = require("./account.route");
const dashboardRoutes = require("./dashboard.route");
const categoryRoutes = require("./category.route");
const tourRoutes = require("./tour.route");
const orderRoutes = require("./order.route");
const userRoutes = require("./user.route");
const contactRoutes = require("./contact.route");
const settingRoutes = require("./setting.route");
const profileRoutes = require("./profile.route");
const uploadRoutes = require("./upload.route");

const authMiddleware = require("../../middlewares/admin/auth.middleware");

router.use('/chat', authMiddleware.verifyToken, require('./chat.route'))
router.use('/account', accountRoutes)
router.use('/dashboard', authMiddleware.verifyToken, dashboardRoutes)
router.use('/review', authMiddleware.verifyToken, require('./review.route'))
router.use('/blog', authMiddleware.verifyToken, require('./article.route'))
router.use('/banner', authMiddleware.verifyToken, require('./banner.route'))
router.use('/category', authMiddleware.verifyToken, categoryRoutes)
router.use('/travel', authMiddleware.verifyToken, require('./travel.route'))
router.use('/guide', authMiddleware.verifyToken, require('./guide.route'))
router.use('/business', authMiddleware.verifyToken, require('./business.route'))
router.use('/schedule', authMiddleware.verifyToken, require('./schedule.route'))
router.use('/operations', authMiddleware.verifyToken, require('./operations.route'))
router.use('/departure', authMiddleware.verifyToken, require('./departure.route'))
router.use('/tour', authMiddleware.verifyToken, tourRoutes)
router.use('/phone-order', authMiddleware.verifyToken, require('./phone-order.route'))
router.use('/order', authMiddleware.verifyToken, orderRoutes)
router.use('/user', authMiddleware.verifyToken, userRoutes)
router.use('/contact', authMiddleware.verifyToken, contactRoutes)
router.use('/setting', authMiddleware.verifyToken, settingRoutes)
router.use('/coupon', authMiddleware.verifyToken, require('./coupon.route'))
router.use('/profile', authMiddleware.verifyToken, profileRoutes)
router.use('/upload', authMiddleware.verifyToken, uploadRoutes)

router.get('/', authMiddleware.verifyToken, (req: TourRequest, res: TourResponse) => {
  const pages: any[] = [
    ["dashboard-view", "dashboard"],
    ["tour-view", "tour/list"],
    ["category-view", "category/list"],
    ["phone-order-manage", "phone-order/list"],
    ["order-view", "order/list"],
    ["chat-serve", "chat/list"],
    ["guide-serve", "guide/list"],
    ["calendar-team-manage", "schedule/list"],
    ["calendar-view", "schedule/list"],
    ["operations-manage", "travel/list"],
    ["setting-manage", "setting/list"]
  ];
  const page = pages.find(item => req.permissions.includes(item[0]));
  responseHelper.redirect(req, res, `/${pathAdmin}/${page ? page[1] : "profile/edit"}`);
});

router.use(authMiddleware.verifyToken, (req: TourRequest, res: TourResponse) => {
  responseHelper.page(req, res, "admin/pages/error-404", {
    pageTitle: "404 Not Found"
  });
})

module.exports = router;
