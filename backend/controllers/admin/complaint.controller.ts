export {};

const Joi = require("joi");
const Complaint = require("../../models/complaint.model");
const Order = require("../../models/order.model");
const operations = require("../../helpers/operations.helper");

const fail = (res, message, status = 400) =>
  res.status(status).json({ code: "error", message });

const defineHandler = (handler: (req: TourRequest, res: TourResponse, next: any) => any) => handler;

module.exports.get = defineHandler(async (req, res) => {
  const status = String(req.query.status || "");
  if(status && !["pending", "processing", "resolved", "rejected"].includes(status)) {
    return fail(res, "Trạng thái không hợp lệ.");
  }
  const page = Number(req.query.page || 1);
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000) {
    return fail(res, "Trang không hợp lệ.");
  }
  const filter = status ? { status } : {};
  const [items, total] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 30).limit(30).lean(),
    Complaint.countDocuments(filter)
  ]);
  const orderIds = [...new Set(items.map(item => item.orderId))];
  const orders = orderIds.length
    ? await Order.find({ _id: { $in: orderIds } }).select("code fullName phone").lean()
    : [];
  const orderById = new Map<string, any>();
  for(const item of orders as any[]) orderById.set(String(item._id), item);
  const safeItems = items.map(item => {
    const order = orderById.get(String(item.orderId));
    return {
      id: String(item._id),
      orderId: item.orderId,
      orderCode: order?.code || "",
      customerName: order?.fullName || "Khách hàng",
      customerPhone: order?.phone || "",
      subject: item.subject,
      content: item.content,
      status: item.status,
      response: item.response || "",
      version: item.version || 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      history: (item.history || []).map(event => ({
        status: event.status,
        response: event.response || "",
        at: event.at || null
      }))
    };
  });
  res.json({ code: "success", data: { items: safeItems, total, page, pageSize: 30 } });
});

module.exports.patchById = defineHandler(async (req, res) => {
  const mongoose = require("mongoose");
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const { error, value } = Joi.object({
    status: Joi.string().valid("processing", "resolved", "rejected").required(),
    response: Joi.string().trim().max(3000).allow("").required(),
    version: Joi.number().integer().min(0).required()
  }).validate(req.body);
  if(error || (value.status !== "processing" && !value.response)) {
    return fail(res, "Cần trạng thái và nội dung phản hồi hợp lệ.");
  }
  const current = await Complaint.findById(req.params.id);
  if(!current) return fail(res, "Không tìm thấy khiếu nại.", 404);
  const allowed = {
    pending: ["processing", "rejected"],
    processing: ["resolved", "rejected"]
  };
  if(!allowed[current.status]?.includes(value.status)) {
    return fail(res, "Trạng thái hiện tại không cho phép thao tác.", 409);
  }
  const updated = await Complaint.findOneAndUpdate({
    _id: current.id, version: value.version, status: current.status
  }, {
    $set: { status: value.status, response: value.response, assignedTo: current.assignedTo || req.account.id },
    $inc: { version: 1 },
    $push: { history: { status: value.status, response: value.response, actor: req.account.id, at: new Date() } }
  }, { new: true });
  if(!updated) return fail(res, "Khiếu nại đã được cập nhật. Vui lòng tải lại.", 409);
  await operations.audit("complaint." + value.status, req.account.id, updated.id);
  await require("../../helpers/travel-notice.helper").create(
    updated.customerId, updated.id + ":complaint:" + updated.version,
    "Cập nhật khiếu nại", updated.subject + " · " + value.status
  );
  res.json({ code: "success", data: updated });
});

