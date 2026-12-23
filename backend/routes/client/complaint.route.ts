export {};
const router = require("express").Router();
const Joi = require("joi");
const auth = require("../../helpers/customer-auth.helper");
const Order = require("../../models/order.model");
const Complaint = require("../../models/complaint.model");
const limits = require("../../middlewares/admin/rate-limit.middleware");

const fail = (res, message, status = 400) =>
  res.status(status).json({ code: "error", message });

router.use(async (req, res, next) => {
  const customer = await auth.fromRequest(req);
  if(!customer) return fail(res, "Vui lòng đăng nhập tài khoản khách.", 401);
  res.locals.customer = customer;
  next();
});

router.get("/", async (req, res) => {
  const complaints = await Complaint.find({ customerId: res.locals.customer.id })
    .sort({ createdAt: -1 }).limit(100);
  res.json({ code: "success", data: complaints });
});

router.post("/", limits.order, async (req, res) => {
  const { error, value } = Joi.object({
    orderId: Joi.string().hex().length(24).required(),
    subject: Joi.string().trim().min(5).max(120).required(),
    content: Joi.string().trim().min(10).max(3000).required()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin khiếu nại không hợp lệ.");

  const customerId = res.locals.customer.id;
  const order = await Order.findOne({ _id: value.orderId, customerId, deleted: false });
  if(!order) return fail(res, "Không tìm thấy đơn của bạn.", 404);

  const complaint = await Complaint.create({
    ...value,
    customerId,
    history: [{ status: "pending", actor: customerId, at: new Date() }]
  });
  res.status(201).json({ code: "success", data: complaint });
});

module.exports = router;
