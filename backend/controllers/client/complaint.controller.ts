export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");

const Joi = require("joi");
const auth = require("../../helpers/customer-auth.helper");
const Order = require("../../models/order.model");
const Complaint = require("../../models/complaint.model");
const limits = require("../../middlewares/admin/rate-limit.middleware");

const pageSize = 20;

const complaintDto = (item, orderCode = "") => ({
  id: String(item._id),
  orderId: item.orderId,
  orderCode,
  subject: item.subject,
  content: item.content,
  status: item.status,
  response: item.response || "",
  dueAt: item.dueAt || null,
  version: item.version || 0,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
  history: (item.history || []).map(event => ({
    status: event.status,
    response: event.response || "",
    at: event.at || null
  }))
});

module.exports.middleware1 = defineHandler(async (req, res, next) => {
  const customer = await auth.fromRequest(req);
  if(!customer) return fail(res, "Vui lòng đăng nhập tài khoản khách.", 401);
  res.locals.customer = customer;
  next();
});

module.exports.get = defineHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000) {
    return fail(res, "Trang khiếu nại không hợp lệ.");
  }
  const customerId = res.locals.customer.id;
  const filter = { customerId, isDemo: { $ne: true } };
  const [items, total] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize).limit(pageSize).lean(),
    Complaint.countDocuments(filter)
  ]);
  const orderIds = [...new Set(items.map(item => item.orderId))];
  const orders = orderIds.length
    ? await Order.find({ _id: { $in: orderIds }, customerId })
      .select("code").lean()
    : [];
  const orderCodes = new Map<string, string>();
  for(const item of orders as any[]) orderCodes.set(String(item._id), item.code);
  res.json({
    code: "success",
    data: {
      items: items.map(item => complaintDto(item, orderCodes.get(String(item.orderId)) || "")),
      total,
      page,
      pageSize
    }
  });
});

module.exports.post = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    orderId: Joi.string().hex().length(24).required(),
    subject: Joi.string().trim().min(5).max(120).required(),
    content: Joi.string().trim().min(10).max(3000).required()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin khiếu nại không hợp lệ.");

  const customerId = res.locals.customer.id;
  const order = await Order.findOne({ _id: value.orderId, customerId, deleted: false })
    .select("code fullName phone");
  if(!order) return fail(res, "Không tìm thấy đơn của bạn.", 404);

  const complaint = await Complaint.create({
    ...value,
    customerId,
    orderCodeSnapshot: order.code || "",
    customerNameSnapshot: order.fullName || "",
    customerPhoneSnapshot: order.phone || "",
    history: [{ status: "pending", actor: customerId, at: new Date() }]
  });
  res.status(201).json({
    code: "success",
    data: complaintDto(complaint.toObject(), order.code)
  });
});
module.exports.limits = limits;
