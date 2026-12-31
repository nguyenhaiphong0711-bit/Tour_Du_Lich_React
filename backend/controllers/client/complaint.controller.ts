export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");

const Joi = require("joi");
const auth = require("../../helpers/customer-auth.helper");
const Order = require("../../models/order.model");
const Complaint = require("../../models/complaint.model");
const ComplaintSequence = require("../../models/complaint-sequence.model");
const limits = require("../../middlewares/admin/rate-limit.middleware");

const pageSize = 20;

const complaintDto = (item, orderCode = "") => ({
  id: String(item._id),
  code: item.code || "",
  orderId: item.orderId,
  orderCode,
  category: item.category || "other",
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

const nextComplaintCode = async (date = new Date()) => {
  const year = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric"
  }).format(date);
  let sequence;
  try {
    sequence = await ComplaintSequence.findOneAndUpdate(
      { _id: year },
      { $inc: { value: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  } catch(error) {
    if((error as { code?: number }).code !== 11000) throw error;
    sequence = await ComplaintSequence.findOneAndUpdate(
      { _id: year },
      { $inc: { value: 1 } },
      { new: true }
    );
  }
  return `KN-${year}-${String(sequence.value).padStart(5, "0")}`;
};
module.exports.nextComplaintCode = nextComplaintCode;

const slaHours = { low: 72, medium: 48, high: 24, urgent: 4 };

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
    content: Joi.string().trim().min(10).max(3000).required(),
    category: Joi.string().valid("hotel", "transport", "service", "guide", "itinerary", "other").default("other")
  }).validate(req.body);
  if(error) return fail(res, "Thông tin khiếu nại không hợp lệ.");

  const customerId = res.locals.customer.id;
  const order = await Order.findOne({ _id: value.orderId, customerId, deleted: false })
    .select("code fullName phone");
  if(!order) return fail(res, "Không tìm thấy đơn của bạn.", 404);

  const createdAt = new Date();
  const code = await nextComplaintCode(createdAt);
  const complaint = await Complaint.create({
    orderId: value.orderId,
    subject: value.subject,
    content: value.content,
    code,
    category: value.category,
    customerId,
    orderCodeSnapshot: order.code || "",
    customerNameSnapshot: order.fullName || "",
    customerPhoneSnapshot: order.phone || "",
    priority: "medium",
    dueAt: new Date(+createdAt + slaHours.medium * 60 * 60 * 1000),
    history: [{ status: "pending", actor: customerId, action: "created", at: createdAt }]
  });
  res.status(201).json({
    code: "success",
    data: complaintDto(complaint.toObject(), order.code)
  });
});

module.exports.reopen = defineHandler(async (req, res) => {
  const mongoose = require("mongoose");
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "Không tìm thấy khiếu nại.", 404);
  const { error, value } = Joi.object({
    version: Joi.number().integer().min(0).required(),
    reason: Joi.string().trim().min(10).max(1000).required()
  }).validate(req.body, { convert: false });
  if(error) return fail(res, "Vui lòng nêu rõ lý do cần mở lại khiếu nại.");
  const customerId = String(res.locals.customer.id);
  const updated = await Complaint.findOneAndUpdate({
    _id: req.params.id,
    customerId,
    isDemo: { $ne: true },
    status: { $in: ["resolved", "rejected"] },
    version: value.version
  }, {
    $set: { status: "processing", resolvedAt: null },
    $inc: { version: 1 },
    $push: {
      history: {
        status: "processing",
        actor: customerId,
        action: "customer_reopened",
        response: "Khách đề nghị mở lại: " + value.reason,
        at: new Date()
      }
    }
  }, { new: true });
  if(!updated) {
    const owned = await Complaint.exists({ _id: req.params.id, customerId, isDemo: { $ne: true } });
    return fail(res, owned ? "Khiếu nại đã thay đổi hoặc đang mở. Vui lòng tải lại.": "Không tìm thấy khiếu nại.", owned ? 409 : 404);
  }
  return res.json({ code: "success", data: complaintDto(updated.toObject()) });
});
module.exports.limits = limits;
