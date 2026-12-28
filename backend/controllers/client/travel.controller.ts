export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");

const mongoose = require("mongoose");
const Joi = require("joi");
const auth = require("../../helpers/customer-auth.helper");
const Request = require("../../models/travel-request.model");
const Notice = require("../../models/customer-notice.model");
const Order = require("../../models/order.model");
const tickets = require("../../helpers/ticket.helper");
const booking = require("../../helpers/booking.helper");
const refundPolicy = require("../../helpers/refund-policy.helper");

module.exports.getTicketByScan = defineHandler(async (req, res) => {
  if(!/^[a-f0-9]{48}$/i.test(req.params.token || "")) return fail(res, "Mã vé không hợp lệ.", 400);
  const Ticket = require("../../models/travel-ticket.model");
  const ticket = await Ticket.findOne({ token: req.params.token });
  if(!ticket) return fail(res, "Không tìm thấy vé.", 404);
  const order = await Order.findOne({ _id: ticket.orderId, deleted: false, status: { $ne: "cancel" }, paymentStatus: "paid" });
  const item = order?.items[ticket.itemIndex];
  if(!order || !item) return fail(res, "Vé không còn hiệu lực.", 410);
  res.json({ code: "success", data: { orderCode: order.code, tourName: item.name, departureDate: item.departureDate,
    cityName: item.cityName || "Liên hệ điều hành", checkedIn: Boolean(ticket.checkedAt), guests: item.quantityAdult + item.quantityChildren + item.quantityBaby } });
});

module.exports.middleware1 = defineHandler(async (req, res, next) => {
  const customer = await auth.fromRequest(req);
  if(!customer) {
    return fail(res, "Vui lòng đăng nhập tài khoản khách.", 401);
  }
  res.locals.customer = customer;
  next();
});

module.exports.getRequests = defineHandler(async (req, res) => {
  const requests = await Request.find({ customerId: res.locals.customer.id }).sort({ createdAt: -1 }).limit(100);
  res.json({ code: "success", data: requests });
});

module.exports.getRefunds = defineHandler(async (req, res) => {
  const orders = await Order.find({ customerId: res.locals.customer.id, deleted: false }).select("_id code");
  const byId = new Map(orders.map(order => [String(order.id), order.code]));
  const Refund = require("../../models/operations.model").Refund;
  const refunds = await Refund.find({ orderId: { $in: orders.map(order => order.id) } }).sort({ updatedAt: -1 }).limit(100);
  res.json({ code: "success", data: refunds.map(refund => ({
    id: refund.id, orderId: String(refund.orderId), orderCode: byId.get(String(refund.orderId)) || "",
    amount: refund.amount, reason: refund.reason, status: refund.status,
    reference: refund.reference || "", note: refund.note || "", createdAt: refund.createdAt,
    updatedAt: refund.updatedAt, completedAt: refund.completedAt
  })) });
});

module.exports.postRequests = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    kind: Joi.string().valid("cancel", "reschedule", "quote").required(),
    orderId: Joi.string().hex().length(24).allow("").default(""),
    departureId: Joi.string().hex().length(24).allow("").default(""),
    itemIndex: Joi.number().integer().min(0).max(19).default(0),
    guests: Joi.number().integer().min(1).max(100).default(1),
    reason: Joi.string().trim().min(5).max(2000).required()
  }).validate(req.body);
  if(error) {
    return fail(res, "Thông tin yêu cầu không hợp lệ.");
  }
  const customerId = res.locals.customer.id;
  let amount = 0;
  if(value.kind !== "quote") {
    if(!value.orderId) return fail(res, "Chọn đơn hàng.");
    const order = await Order.findOne({ _id: value.orderId, customerId, deleted: false, status: "initial" });
    if(!order) {
      return fail(res, "Không tìm thấy đơn có thể điều chỉnh.", 404);
    }
    const first = Math.min(...order.items.map(item => +new Date(item.departureDate)));
    if(!Number.isFinite(first) || first - Date.now() < 86400000) {
      return fail(res, "Cần liên hệ điều hành khi còn dưới 24 giờ.");
    }
    if(value.kind === "cancel") {
      amount = refundPolicy.assess(order).refundAmount;
    } else if(!value.departureId || !order.items[value.itemIndex]) {
      return fail(res, "Chọn dòng tour và lịch mới.");
    }
    const existing = await Request.exists({ orderId: order.id, status: "pending" });
    if(existing) {
      return fail(res, "Đơn đã có yêu cầu đang chờ xử lý.", 409);
    }
  }
  const request = await Request.create({ ...value, customerId, amount });
  res.json({ code: "success", data: request });
});

module.exports.postRequestsByIdAccept = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  try {
    const request = await Request.findOne({
      _id: req.params.id, customerId: res.locals.customer.id, kind: "quote", status: "quoted"
    });
    if(!request) {
      return fail(res, "Báo giá không còn hiệu lực.", 409);
    }
    const customer = res.locals.customer;
    const order = await booking.create({
      fullName: customer.fullName || "Khách du lịch",
      phone: customer.phone,
      email: customer.email,
      paymentMethod: "money",
      items: [{
        tourId: request.tourId, departureId: request.departureId || undefined,
        locationFrom: request.locationFrom, quantityAdult: request.guests,
        quantityChildren: 0, quantityBaby: 0
      }]
    }, { customerId: customer.id, customerEmail: customer.email, quoteId: request.id });
    await require("../../helpers/operations.helper").publish(req.app, "created", order);
    res.json({ code: "success", data: { code: order.code, phone: order.phone } });
  } catch(error) {
    fail(res, error.message);
  }
});

module.exports.getSchedulesByIdById = defineHandler(async (req, res) => {
  const index = Number(req.params.index);
  if(!mongoose.isValidObjectId(req.params.orderId) || !Number.isInteger(index) || index < 0) {
    return fail(res, "Đơn không hợp lệ.");
  }
  const order = await Order.findOne({ _id: req.params.orderId, customerId: res.locals.customer.id, deleted: false });
  const item = order?.items[index];
  if(!item?.departureId) return fail(res, "Tour không có lịch quản lý.", 404);
  const schedules = await require("../../models/departure.model").find({
    tourId: item.tourId, status: "active", _id: { $ne: item.departureId },
    departureDate: { $gte: new Date() }, stockAdult: { $gte: item.quantityAdult },
    stockChildren: { $gte: item.quantityChildren }, stockBaby: { $gte: item.quantityBaby }
  }).sort({ departureDate: 1 });
  res.json({ code: "success", data: schedules });
});

module.exports.getTicketsByIdById = defineHandler(async (req, res) => {
  const index = Number(req.params.index);
  if(!mongoose.isValidObjectId(req.params.orderId) || !Number.isInteger(index) || index < 0) {
    return fail(res, "Vé không hợp lệ.");
  }
  const order = await Order.findOne({ _id: req.params.orderId, customerId: res.locals.customer.id, deleted: false });
  if(!order) {
    return fail(res, "Không tìm thấy đơn.", 404);
  }
  try {
    await tickets.pdf(res, order, index);
  } catch(error) {
    if(!res.headersSent) {
      fail(res, error.message);
    }
  }
});

module.exports.getNotices = defineHandler(async (req, res) => {
  const notices = await Notice.find({ customerId: res.locals.customer.id }).sort({ createdAt: -1 }).limit(100);
  res.json({ code: "success", data: notices });
});

module.exports.patchNoticesById = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  const notice = await Notice.findOneAndUpdate({
    _id: req.params.id, customerId: res.locals.customer.id
  }, { $set: { readAt: new Date() } }, { new: true });
  if(!notice) {
    return fail(res, "Không tìm thấy thông báo.", 404);
  }
  res.json({ code: "success" });
});

