export {};
const Joi = require("joi");
const mongoose = require("mongoose");
const { defineHandler, fail } = require("../../helpers/controller.helper");
const Feedback = require("../../models/guide-feedback.model");
const operations = require("../../helpers/operations.helper");
const { contextDto } = require("../../src/helpers/dto");

const statuses = ["published", "under_review", "hidden"];
const statusNames = {
  published: "Đang hiển thị",
  under_review: "Đang xem xét",
  hidden: "Đã ẩn"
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
  const [items, total, counts, summary] = await Promise.all([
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
    ])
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
