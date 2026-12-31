export {};
const Joi = require("joi");
const mongoose = require("mongoose");
const { defineHandler, fail } = require("../../helpers/controller.helper");
const Feedback = require("../../models/guide-feedback.model");
const Partner = require("../../models/partner.model");
const Assignment = require("../../models/partner-assignment.model");
const Order = require("../../models/order.model");
const Complaint = require("../../models/complaint.model");
const DepartureOperations = require("../../models/departure-operations.model");
const operations = require("../../helpers/operations.helper");
const { contextDto } = require("../../src/helpers/dto");

const statuses = ["published", "under_review", "hidden"];
const statusNames = {
  published: "Đang hiển thị",
  under_review: "Đang xem xét",
  hidden: "Đã ẩn"
};
const day = value => value ? new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }) : "";
const assignmentMatches = (assignment, item) => String(assignment.tourId) === String(item.tourId) && (
  assignment.departureId
    ? String(assignment.departureId) === String(item.departureId || "")
    : day(assignment.serviceDate) === day(item.departureDate)
);

const getGuidePerformance = async () => {
  const partners = await Partner.find({ type: "guide", deleted: false })
    .select("name status").sort({ name: 1 }).lean();
  if(!partners.length) return [];
  const guideIds = partners.map(item => String(item._id));
  const assignments = await Assignment.find({
    partnerId: { $in: guideIds },
    deleted: false,
    status: { $in: ["confirmed", "accepted", "in_progress", "completed"] }
  }).select("tourId departureId partnerId serviceDate status").lean();
  const tourIds = [...new Set(assignments.map(item => String(item.tourId)))];
  const departureIds = [...new Set(assignments.map(item => String(item.departureId || "")).filter(Boolean))];
  const [lines, feedbackRows, operationsRows] = await Promise.all([
    tourIds.length ? Order.aggregate([
      { $match: {
        deleted: false,
        paymentStatus: "paid",
        status: { $ne: "cancel" },
        "items.tourId": { $in: tourIds }
      } },
      { $unwind: { path: "$items", includeArrayIndex: "itemIndex" } },
      { $match: { "items.tourId": { $in: tourIds } } },
      { $project: {
        orderId: "$_id",
        itemIndex: 1,
        tourId: "$items.tourId",
        departureId: { $ifNull: ["$items.departureId", ""] },
        departureDate: "$items.departureDate",
        guests: { $add: ["$items.quantityAdult", "$items.quantityChildren", "$items.quantityBaby"] }
      } }
    ]) : Promise.resolve([]),
    Feedback.aggregate([
      { $match: {
        guidePartnerId: { $in: guideIds },
        status: "published",
        isDemo: { $ne: true }
      } },
      { $group: { _id: "$guidePartnerId", count: { $sum: 1 }, averageRating: { $avg: "$rating" } } }
    ]),
    departureIds.length
      ? DepartureOperations.find({ departureId: { $in: departureIds } }).select("departureId status incidents").lean()
      : Promise.resolve([])
  ]);
  const operationByDeparture = new Map<string, any>(operationsRows.map(item => [String(item.departureId), item] as [string, any]));
  const metrics = new Map<string, any>(guideIds.map(id => [id, {
    guidePartnerId: id,
    trips: new Set(),
    totalAssignments: 0,
    completedAssignments: 0,
    passengersServed: 0,
    orderIds: new Set(),
    incidentDepartures: new Set(),
    incidentCount: 0,
    resolvedIncidentCount: 0
  }] as [string, any]));
  for(const assignment of assignments) {
    const metric = metrics.get(String(assignment.partnerId));
    if(!metric) continue;
    const tripKey = String(assignment.departureId || (String(assignment.tourId) + ":" + day(assignment.serviceDate)));
    metric.trips.add(tripKey);
    metric.totalAssignments += 1;
    const operation = assignment.departureId ? operationByDeparture.get(String(assignment.departureId)) : null;
    if(assignment.status === "completed" || ["completed", "closed"].includes(operation?.status)) {
      metric.completedAssignments += 1;
    }
    for(const line of lines) {
      if(assignmentMatches(assignment, line)) {
        const lineKey = String(line.orderId) + ":" + String(line.itemIndex);
        if(!metric.orderIds.has(lineKey)) {
          metric.orderIds.add(lineKey);
          metric.passengersServed += Number(line.guests) || 0;
        }
      }
    }
    const operationKey = String(assignment.departureId || "");
    if(operation && !metric.incidentDepartures.has(operationKey)) {
      metric.incidentDepartures.add(operationKey);
      metric.incidentCount += (operation.incidents || []).length;
      metric.resolvedIncidentCount += (operation.incidents || []).filter(item => item.status === "resolved").length;
    }
  }
  const orderIds = [...new Set([...metrics.values()].flatMap(item => [...item.orderIds].map(key => key.split(":")[0])))];
  const complaints = orderIds.length
    ? await Complaint.find({ orderId: { $in: orderIds }, category: "guide", isDemo: { $ne: true } })
        .select("orderId").lean()
    : [];
  const guideNames = new Map<string, string>(partners.map(item => [String(item._id), item.name] as [string, string]));
  const feedbackByGuide = new Map<string, any>(feedbackRows.map(item => [String(item._id), item] as [string, any]));
  const complaintOrders = new Set(complaints.map(item => String(item.orderId)));
  return [...metrics.values()].map(metric => {
    const orderIdsForGuide = new Set([...metric.orderIds].map(key => key.split(":")[0]));
    const guideComplaintCount = [...complaintOrders].filter(id => orderIdsForGuide.has(id)).length;
    const feedback = feedbackByGuide.get(metric.guidePartnerId) || {};
    return {
      guidePartnerId: metric.guidePartnerId,
      guideName: guideNames.get(metric.guidePartnerId) || "Hướng dẫn viên đã xóa",
      trips: metric.trips.size,
      passengersServed: metric.passengersServed,
      feedbackCount: feedback.count || 0,
      averageRating: feedback.averageRating || 0,
      complaintCount: guideComplaintCount,
      incidentCount: metric.incidentCount,
      resolvedIncidentCount: metric.resolvedIncidentCount,
      completionRate: metric.totalAssignments
        ? Math.round(metric.completedAssignments * 10000 / metric.totalAssignments) / 100
        : 0
    };
  }).sort((a, b) => b.trips - a.trips || a.guideName.localeCompare(b.guideName, "vi"));
};

module.exports.middleware1 = defineHandler((req, res, next) => {
  if(!req.permissions.includes("operations-manage") && !req.permissions.includes("setting-manage")) {
    return fail(res, "Bạn không có quyền xem phản hồi hướng dẫn viên.", 403);
  }
  next();
});

module.exports.get = defineHandler(async (req, res) => {
  const status = String(req.query.status || "all");
  const rating = String(req.query.rating || "all");
  const keyword = String(req.query.keyword || "").trim().slice(0, 100);
  const page = Number(req.query.page || 1);
  if(!["all", ...statuses].includes(status) ||
    !["all", "low", "1", "2", "3", "4", "5"].includes(rating) ||
    !Number.isSafeInteger(page) || page < 1 || page > 10000) {
    return fail(res, "Bộ lọc phản hồi không hợp lệ.");
  }
  const baseFilter: Record<string, unknown> = {};
  if(rating === "low") baseFilter.rating = { $lte: 2 };
  else if(rating !== "all") baseFilter.rating = Number(rating);
  if(keyword) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = new RegExp(escaped, "i");
    baseFilter.$or = [
      { guideNameSnapshot: expression },
      { tourNameSnapshot: expression },
      { customerNameSnapshot: expression },
      { content: expression },
      { adminResponse: expression }
    ];
  }
  const filter: Record<string, unknown> = { ...baseFilter };
  if(status !== "all") filter.status = status;
  const [items, total, counts, summary, guidePerformance] = await Promise.all([
    Feedback.find(filter).sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * 30).limit(30).lean(),
    Feedback.countDocuments(filter),
    Promise.all(statuses.map(async item => [
      item,
      await Feedback.countDocuments({ ...baseFilter, status: item })
    ] as const)),
    Feedback.aggregate([
      { $match: baseFilter },
      { $group: {
        _id: null,
        total: { $sum: 1 },
        averageRating: { $avg: "$rating" },
        lowRating: { $sum: { $cond: [{ $lte: ["$rating", 2] }, 1, 0] } }
      } }
    ]),
    getGuidePerformance()
  ]);
  res.json({
    code: "success",
    data: {
      ...contextDto(res.locals),
      pageTitle: "Đánh giá hướng dẫn viên",
      items: items.map(item => ({
        id: String(item._id),
        orderId: String(item.orderId),
        guidePartnerId: item.guidePartnerId,
        guideName: item.guideNameSnapshot,
        tourName: item.tourNameSnapshot,
        departureDate: item.departureDateSnapshot || null,
        customerName: item.customerNameSnapshot,
        rating: item.rating,
        punctuality: item.punctuality,
        communication: item.communication,
        professionalism: item.professionalism,
        safety: item.safety,
        content: item.content,
        status: item.status,
        statusName: statusNames[item.status],
        adminResponse: item.adminResponse || "",
        respondedAt: item.respondedAt || null,
        version: item.version || 0,
        isDemo: !!item.isDemo,
        createdAt: item.createdAt
      })),
      counts: Object.fromEntries(counts),
      summary: summary[0] || { total: 0, averageRating: 0, lowRating: 0 },
      guidePerformance,
      total,
      page,
      pageSize: 30
    }
  });
});

module.exports.patchById = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "Phản hồi không hợp lệ.", 400);
  const { error, value } = Joi.object({
    status: Joi.string().valid(...statuses),
    adminResponse: Joi.string().trim().max(1000).allow(""),
    version: Joi.number().integer().min(0).required()
  }).or("status", "adminResponse").validate(req.body);
  if(error) return fail(res, "Thông tin xử lý phản hồi không hợp lệ.");
  const current = await Feedback.findById(req.params.id);
  if(!current) return fail(res, "Không tìm thấy phản hồi.", 404);
  const set: Record<string, unknown> = {};
  if(value.status) set.status = value.status;
  const responseChanged = typeof value.adminResponse === "string" &&
    value.adminResponse !== (current.adminResponse || "");
  if(typeof value.adminResponse === "string") set.adminResponse = value.adminResponse;
  if(responseChanged) {
    set.respondedAt = new Date();
    set.respondedBy = String(req.account.id);
  }

  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await Feedback.findOneAndUpdate({
        _id: current.id,
        version: value.version
      }, {
        $set: set,
        $inc: { version: 1 }
      }, { new: true, session });
      if(!updated) return;
      await operations.auditChange({
        action: responseChanged ? "guide-feedback.responded" : "guide-feedback.moderated",
        actor: req.account.id,
        entityType: "guide-feedback",
        entityId: updated.id,
        before: { status: current.status, rating: current.rating, version: current.version, hasResponse: !!current.adminResponse },
        after: { status: updated.status, rating: updated.rating, version: updated.version, hasResponse: !!updated.adminResponse },
        session
      });
      if(responseChanged && !updated.isDemo) {
        await require("../../helpers/travel-notice.helper").create(
          updated.customerId,
          updated.id + ":guide-feedback:response:" + String(updated.version),
          "Phản hồi về hướng dẫn viên đã được cập nhật",
          updated.tourNameSnapshot + " · Hướng dẫn viên " + updated.guideNameSnapshot,
          session
        );
      }
    });
  } finally {
    await session.endSession();
  }
  if(!updated) return fail(res, "Phản hồi vừa được cập nhật ở nơi khác. Vui lòng tải lại.", 409);
  res.json({ code: "success", data: { id: String(updated.id), status: updated.status, version: updated.version } });
});
