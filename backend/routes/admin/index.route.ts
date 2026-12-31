export {};
const responseHelper = require("../../helpers/response.helper");
const router = require("express").Router();
const controller = require("../../controllers/admin/index.controller");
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
router.use('/guide-feedback', authMiddleware.verifyToken, require('./guide-feedback.route'))
router.use('/business', authMiddleware.verifyToken, require('./business.route'))
router.use('/payable-approval', authMiddleware.verifyToken, require('./payable-approval.route'))
router.use('/reconciliation', authMiddleware.verifyToken, require('./reconciliation.route'))
router.use('/schedule', authMiddleware.verifyToken, require('./schedule.route'))
router.use('/operations', authMiddleware.verifyToken, require('./operations.route'))
router.use('/departure', authMiddleware.verifyToken, require('./departure.route'))
router.use('/departure-operations', authMiddleware.verifyToken, require('./departure-operations.route'))
router.use('/departure-settlement', authMiddleware.verifyToken, require('./departure-settlement.route'))
router.use('/finance-report', authMiddleware.verifyToken, require('./finance-report.route'))
router.use('/tour', authMiddleware.verifyToken, tourRoutes)
router.use('/phone-order', authMiddleware.verifyToken, require('./phone-order.route'))
router.use('/order', authMiddleware.verifyToken, orderRoutes)
router.use('/user', authMiddleware.verifyToken, userRoutes)
router.use('/contact', authMiddleware.verifyToken, contactRoutes)
router.use('/setting', authMiddleware.verifyToken, settingRoutes)
router.use('/coupon', authMiddleware.verifyToken, require('./coupon.route'))
router.use('/profile', authMiddleware.verifyToken, profileRoutes)
router.use('/upload', authMiddleware.verifyToken, uploadRoutes)

router.get('/', authMiddleware.verifyToken, controller.get);

router.use(authMiddleware.verifyToken, controller.notFound)

module.exports = router;
