export {};
const Joi = require("joi");
const mongoose = require("mongoose");
const { defineHandler, fail } = require("../../helpers/controller.helper");
const Assignment = require("../../models/partner-assignment.model");
const Feedback = require("../../models/guide-feedback.model");
const Order = require("../../models/order.model");
const Partner = require("../../models/partner.model");

const rating = Joi.number().integer().min(1).max(5).required();
const feedbackInput = Joi.object({
  orderId: Joi.string().hex().length(24).required(),
  guidePartnerId: Joi.string().hex().length(24).required(),
  rating,
  punctuality: rating,
  communication: rating,
  professionalism: rating,
  safety: rating,
  content: Joi.string().trim().min(3).max(1500).required()
});
const editInput = Joi.object({
  rating,
  punctuality: rating,
  communication: rating,
  professionalism: rating,
  safety: rating,
  content: Joi.string().trim().min(3).max(1500).required(),
  version: Joi.number().integer().min(0).required()
});

const dateKey = value => value
  ? new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" })
  : "";
const activeGuideStatuses = ["confirmed", "accepted", "in_progress", "completed"];

const assignmentMatches = (rows, item) => rows.find(row =>
  String(row.tourId) === String(item.tourId) &&
  (row.departureId
    ? row.departureId === String(item.departureId || "")
    : dateKey(row.serviceDate) === dateKey(item.departureDate))
);

const feedbackDto = item => ({
  id: String(item._id),
  rating: item.rating,
  punctuality: item.punctuality,
  communication: item.communication,
  professionalism: item.professionalism,
  safety: item.safety,
  content: item.content,
  status: item.status,
  adminResponse: item.adminResponse || "",
  respondedAt: item.respondedAt || null,
  version: item.version || 0,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt
});

const findEligibleContext = async (customerId, orderId, guidePartnerId) => {
  const [order, guide] = await Promise.all([
    Order.findOne({
      _id: orderId,
      customerId,
      deleted: false,
      status: "done",
      paymentStatus: "paid"
    }).select("code items"),
    Partner.findOne({ _id: guidePartnerId, type: "guide", deleted: false })
      .select("name type")
  ]);
  if(!order || !guide) return null;

  const tourIds = [...new Set((order.items || []).map(item => String(item.tourId || "")))];
  const assignments = await Assignment.find({
    partnerId: String(guide.id),
    tourId: { $in: tourIds },
    status: { $in: activeGuideStatuses },
    deleted: false,
    serviceDate: { $lte: new Date() }
  }).select("tourId departureId serviceDate");
  const item = (order.items || []).find(orderItem => !!assignmentMatches(assignments, orderItem));
  if(!item) return null;
  return { order, guide, item };
};

module.exports.get = defineHandler(async (req, res) => {
  const customerId = String(res.locals.customer.id);
  const orders = await Order.find({
    customerId,
    deleted: false,
    status: "done",
    paymentStatus: "paid"
  }).select("code items").sort({ updatedAt: -1, _id: -1 }).limit(100);
  if(!orders.length) {
    return res.json({ code: "success", data: { items: [] } });
  }

  const tourIds = [...new Set(orders.flatMap(order =>
    (order.items || []).map(item => String(item.tourId || ""))
  ))];
  const assignments = await Assignment.find({
    tourId: { $in: tourIds },
    status: { $in: activeGuideStatuses },
    deleted: false,
    serviceDate: { $lte: new Date() }
  }).select("tourId departureId partnerId serviceDate");
  const guideIds = [...new Set(assignments.map(item => String(item.partnerId || "")))]
    .filter(id => mongoose.isValidObjectId(id));
  if(!guideIds.length) {
    return res.json({ code: "success", data: { items: [] } });
  }

  const [guides, feedbacks] = await Promise.all([
    Partner.find({ _id: { $in: guideIds }, type: "guide", deleted: false })
      .select("name").sort({ name: 1 }),
    Feedback.find({
      customerId,
      orderId: { $in: orders.map(item => item._id) },
      isDemo: { $ne: true }
    })
  ]);
  const guideById = new Map<string, any>(guides.map(item => [String(item.id), item] as const));
  const feedbackByKey = new Map<string, any>(feedbacks.map(item =>
    [String(item.orderId) + ":" + item.guidePartnerId, item] as const
  ));
  const seen = new Set<string>();
  const items = [];

  for(const order of orders) {
    for(const orderItem of order.items || []) {
      const matchingRows = assignments.filter(row =>
        String(row.tourId) === String(orderItem.tourId)
      );
      const assignment = assignmentMatches(matchingRows, orderItem);
      if(!assignment) continue;
      const guideId = String(assignment.partnerId);
      const guide = guideById.get(guideId);
      if(!guide) continue;
      const key = String(order.id) + ":" + guideId;
      if(seen.has(key)) continue;
      seen.add(key);
      const existing = feedbackByKey.get(key);
      items.push({
        orderId: String(order.id),
        orderCode: order.code,
        tourId: String(orderItem.tourId),
        tourName: orderItem.name || "Tour đã đặt",
        departureDate: orderItem.departureDate || assignment.serviceDate,
        guidePartnerId: guideId,
        guideName: guide.name,
        feedback: existing ? feedbackDto(existing) : null
      });
    }
  }
  res.json({ code: "success", data: { items } });
});

module.exports.create = defineHandler(async (req, res) => {
  const { error, value } = feedbackInput.validate(req.body, { convert: false });
  if(error) return fail(res, "Vui lòng đánh giá đủ tiêu chí và nhập nhận xét từ 3 ký tự.");
  const customerId = String(res.locals.customer.id);
  const eligible = await findEligibleContext(customerId, value.orderId, value.guidePartnerId);
  if(!eligible) {
    return fail(res, "Chỉ chủ đơn đã hoàn thành mới được đánh giá hướng dẫn viên của đoàn.", 403);
  }
  const existing = await Feedback.exists({
    customerId,
    orderId: eligible.order.id,
    guidePartnerId: String(eligible.guide.id)
  });
  if(existing) return fail(res, "Bạn đã gửi phản hồi cho hướng dẫn viên trong đơn này.", 409);
  try {
    const [created] = await Feedback.create([{
      customerId,
      customerNameSnapshot: String(res.locals.customer.fullName || "Khách hàng").slice(0, 80),
      orderId: eligible.order.id,
      guidePartnerId: String(eligible.guide.id),
      guideNameSnapshot: eligible.guide.name,
      tourId: String(eligible.item.tourId),
      tourNameSnapshot: eligible.item.name || "Tour đã đặt",
      departureDateSnapshot: eligible.item.departureDate || null,
      rating: value.rating,
      punctuality: value.punctuality,
      communication: value.communication,
      professionalism: value.professionalism,
      safety: value.safety,
      content: value.content,
      status: "published",
      version: 0,
      isDemo: false
    }]);
    return res.status(201).json({ code: "success", data: { feedback: feedbackDto(created) } });
  } catch(error) {
    if((error as { code?: number }).code === 11000) {
      return fail(res, "Bạn đã gửi phản hồi cho hướng dẫn viên trong đơn này.", 409);
    }
    throw error;
  }
});

module.exports.patchById = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "Phản hồi không hợp lệ.", 400);
  const { error, value } = editInput.validate(req.body, { convert: false });
  if(error) return fail(res, "Thông tin cập nhật phản hồi không hợp lệ.");
  const updated = await Feedback.findOneAndUpdate({
    _id: req.params.id,
    customerId: String(res.locals.customer.id),
    isDemo: { $ne: true },
    version: value.version
  }, {
    $set: {
      rating: value.rating,
      punctuality: value.punctuality,
      communication: value.communication,
      professionalism: value.professionalism,
      safety: value.safety,
      content: value.content,
      status: "under_review",
      adminResponse: "",
      respondedBy: "",
      respondedAt: null
    },
    $inc: { version: 1 }
  }, { new: true });
  if(!updated) return fail(res, "Phản hồi vừa thay đổi hoặc không thuộc tài khoản này.", 409);
  res.json({ code: "success", data: { feedback: feedbackDto(updated) } });
});
