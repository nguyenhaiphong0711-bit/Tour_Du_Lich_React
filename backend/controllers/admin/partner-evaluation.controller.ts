const Joi = require("joi");
const mongoose = require("mongoose");
const { defineHandler, fail, ok } = require("../../helpers/controller.helper");
const Assignment = require("../../models/partner-assignment.model");
const Evaluation = require("../../models/partner-evaluation.model");
const Partner = require("../../models/partner.model");
const Tour = require("../../models/tour.model");
const operations = require("../../helpers/operations.helper");
const { contextDto } = require("../../src/helpers/dto");
export {};

const partnerTypes = ["supplier", "hotel", "vehicle"];
const scoreFields = ["quality", "timeliness", "cooperation", "value"];
const scoreShape = Object.fromEntries(scoreFields.map(field => [
  field,
  Joi.number().integer().min(1).max(5).required()
]));
const evaluationFields = {
  ...scoreShape,
  note: Joi.string().trim().min(5).max(2000).required()
};
const evaluationSchema = Joi.object({
  assignmentId: Joi.string().hex().length(24).required(),
  ...evaluationFields
});
const updateSchema = Joi.object({
  ...evaluationFields,
  version: Joi.number().integer().min(0).required()
});
const isProduction = () => process.env.NODE_ENV === "production";
const rounded = value => Math.round((Number(value) || 0) * 100) / 100;
const average = item => rounded((item.quality + item.timeliness + item.cooperation + item.value) / 4);

const evaluationDto = item => ({
  id: String(item._id),
  assignmentId: String(item.assignmentId),
  partnerId: item.partnerId,
  partnerName: item.partnerNameSnapshot,
  partnerType: item.partnerTypeSnapshot,
  tourId: item.tourId,
  tourName: item.tourNameSnapshot,
  departureId: item.departureId || "",
  service: item.serviceSnapshot,
  serviceDate: item.serviceDateSnapshot,
  quality: item.quality,
  timeliness: item.timeliness,
  cooperation: item.cooperation,
  value: item.value,
  averageRating: average(item),
  note: item.note,
  evaluatedBy: item.evaluatedBy,
  version: item.version || 0,
  isDemo: !!item.isDemo,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt
});

const assignmentDto = (item, partner, tourName) => ({
  id: String(item._id),
  partnerId: String(item.partnerId),
  partnerName: partner?.name || "Nhà cung cấp đã xóa",
  tourId: item.tourId,
  tourName: tourName || item.tourId,
  departureId: item.departureId || "",
  service: item.service,
  serviceDate: item.serviceDate,
  isDemo: !!item.isDemo
});

const getPartnerFilter = (): Record<string, any> => {
  const filter: Record<string, any> = { deleted: false, type: { $in: partnerTypes } };
  if(isProduction()) filter.isDemo = { $ne: true };
  return filter;
};

module.exports.get = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    page: Joi.number().integer().min(1).max(10000).default(1),
    partnerId: Joi.string().hex().length(24).allow("").default(""),
    keyword: Joi.string().trim().max(100).allow("").default(""),
    from: Joi.date().iso().allow("", null),
    to: Joi.date().iso().allow("", null)
  }).validate(req.query);
  if(error) return fail(res, "Bộ lọc đánh giá nhà cung cấp không hợp lệ.");
  if(value.from && value.to && value.from > value.to) {
    return fail(res, "Ngày bắt đầu không được sau ngày kết thúc.");
  }

  const partners = await Partner.find(getPartnerFilter()).select("name type status isDemo")
    .sort({ name: 1 }).limit(500).lean();
  const match: Record<string, any> = { isDemo: isProduction() ? { $ne: true } : { $in: [true, false, null] } };
  if(value.partnerId) match.partnerId = value.partnerId;
  if(value.from || value.to) {
    match.serviceDateSnapshot = {};
    if(value.from) match.serviceDateSnapshot.$gte = value.from;
    if(value.to) match.serviceDateSnapshot.$lte = value.to;
  }
  if(value.keyword) {
    const escaped = value.keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = new RegExp(escaped, "i");
    match.$or = [
      { partnerNameSnapshot: expression },
      { serviceSnapshot: expression },
      { tourNameSnapshot: expression },
      { tourId: expression }
    ];
  }

  const pageSize = 25;
  const [items, total, summaryRows, partnerRows, completedAssignments] = await Promise.all([
    Evaluation.find(match).sort({ serviceDateSnapshot: -1, _id: -1 })
      .skip((value.page - 1) * pageSize).limit(pageSize).lean(),
    Evaluation.countDocuments(match),
    Evaluation.aggregate([
      { $match: match },
      { $group: {
        _id: null,
        total: { $sum: 1 },
        averageQuality: { $avg: "$quality" },
        averageTimeliness: { $avg: "$timeliness" },
        averageCooperation: { $avg: "$cooperation" },
        averageValue: { $avg: "$value" }
      } }
    ]),
    Evaluation.aggregate([
      { $match: match },
      { $group: {
        _id: "$partnerId",
        partnerName: { $last: "$partnerNameSnapshot" },
        evaluationCount: { $sum: 1 },
        quality: { $avg: "$quality" },
        timeliness: { $avg: "$timeliness" },
        cooperation: { $avg: "$cooperation" },
        value: { $avg: "$value" }
      } },
      { $sort: { evaluationCount: -1, partnerName: 1 } },
      { $limit: 100 }
    ]),
    Assignment.find({
      deleted: false,
      status: "completed",
      partnerId: { $in: partners.map(item => String(item._id)) },
      ...(isProduction() ? { isDemo: { $ne: true } } : {})
    }).sort({ serviceDate: -1, _id: -1 }).limit(500).lean()
  ]);

  const assignmentIds = completedAssignments.map(item => item._id);
  const [evaluatedIds, tours] = assignmentIds.length
    ? await Promise.all([
      Evaluation.distinct("assignmentId", { assignmentId: { $in: assignmentIds } }),
      Tour.find({ _id: { $in: [...new Set(completedAssignments.map(item => item.tourId))] } })
        .select("name").lean()
    ])
    : [[], []];
  const evaluatedSet = new Set(evaluatedIds.map(String));
  const partnerById = new Map(partners.map(item => [String(item._id), item]));
  const tourById = new Map(tours.map(item => [String(item._id), item.name]));
  const availableAssignments = completedAssignments
    .filter(item => !evaluatedSet.has(String(item._id)))
    .slice(0, 200)
    .map(item => assignmentDto(item, partnerById.get(String(item.partnerId)), tourById.get(String(item.tourId))));
  const summaryRow = summaryRows[0] || {};
  const partnerSummary = partnerRows.map(item => ({
    partnerId: String(item._id),
    partnerName: item.partnerName,
    evaluationCount: item.evaluationCount,
    quality: rounded(item.quality),
    timeliness: rounded(item.timeliness),
    cooperation: rounded(item.cooperation),
    value: rounded(item.value),
    averageRating: rounded((item.quality + item.timeliness + item.cooperation + item.value) / 4)
  }));

  return ok(res, {
    ...contextDto(res.locals),
    pageTitle: "Đánh giá nhà cung cấp",
    items: items.map(evaluationDto),
    partners: partners.map(item => ({
      id: String(item._id), name: item.name, type: item.type, status: item.status, isDemo: !!item.isDemo
    })),
    availableAssignments,
    summary: {
      total: summaryRow.total || 0,
      quality: rounded(summaryRow.averageQuality),
      timeliness: rounded(summaryRow.averageTimeliness),
      cooperation: rounded(summaryRow.averageCooperation),
      value: rounded(summaryRow.averageValue),
      averageRating: summaryRow.total
        ? rounded((summaryRow.averageQuality + summaryRow.averageTimeliness + summaryRow.averageCooperation + summaryRow.averageValue) / 4)
        : 0
    },
    partnerSummary,
    total,
    page: value.page,
    pageSize
  });
});

module.exports.create = defineHandler(async (req, res) => {
  const { error, value } = evaluationSchema.validate(req.body);
  if(error) return fail(res, "Điểm đánh giá hoặc ghi chú nội bộ không hợp lệ.");
  const assignment = await Assignment.findOne({ _id: value.assignmentId, deleted: false });
  if(!assignment) return fail(res, "Không tìm thấy phân công dịch vụ.", 404);
  if(assignment.status !== "completed") {
    return fail(res, "Chỉ được đánh giá phân công đã hoàn thành.", 409);
  }
  const partner = await Partner.findOne({
    _id: assignment.partnerId,
    deleted: false,
    type: { $in: partnerTypes }
  });
  if(!partner) return fail(res, "Phân công không thuộc nhà cung cấp dịch vụ hợp lệ.", 409);
  if(isProduction() && (assignment.isDemo || partner.isDemo)) {
    return fail(res, "Không thể tạo đánh giá từ dữ liệu demo trên production.", 409);
  }
  const tour = await Tour.findById(assignment.tourId).select("name").lean();
  try {
    const evaluation = await Evaluation.create({
      assignmentId: assignment._id,
      partnerId: String(partner._id),
      partnerNameSnapshot: partner.name,
      partnerTypeSnapshot: partner.type,
      tourId: assignment.tourId,
      tourNameSnapshot: tour?.name || assignment.tourId,
      departureId: assignment.departureId || "",
      serviceSnapshot: assignment.service,
      serviceDateSnapshot: assignment.serviceDate,
      quality: value.quality,
      timeliness: value.timeliness,
      cooperation: value.cooperation,
      value: value.value,
      note: value.note,
      evaluatedBy: String(req.account.id),
      isDemo: !!assignment.isDemo || !!partner.isDemo
    });
    await operations.audit("partner-evaluation.created", req.account.id, evaluation.id);
    return ok(res, { evaluation: evaluationDto(evaluation), tourName: tour?.name || assignment.tourId });
  } catch(createError) {
    if(createError.code === 11000) {
      return fail(res, "Phân công này đã được đánh giá.", 409);
    }
    return fail(res, createError.message || "Không lưu được đánh giá.");
  }
});

module.exports.update = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "ID đánh giá không hợp lệ.");
  const { error, value } = updateSchema.validate(req.body);
  if(error) return fail(res, "Thông tin cập nhật đánh giá không hợp lệ.");
  if(isProduction() && await Evaluation.exists({ _id: req.params.id, isDemo: true })) {
    return fail(res, "Không thể sửa đánh giá demo trên production.", 409);
  }
  const updated = await Evaluation.findOneAndUpdate(
    { _id: req.params.id, version: value.version },
    {
      $set: {
        quality: value.quality,
        timeliness: value.timeliness,
        cooperation: value.cooperation,
        value: value.value,
        note: value.note,
        evaluatedBy: String(req.account.id)
      },
      $inc: { version: 1 }
    },
    { new: true, runValidators: true }
  );
  if(!updated) {
    const exists = await Evaluation.exists({ _id: req.params.id });
    return fail(res, exists ? "Đánh giá đã được sửa ở phiên khác. Hãy tải lại trước khi lưu." : "Không tìm thấy đánh giá.", exists ? 409 : 404);
  }
  await operations.audit("partner-evaluation.updated", req.account.id, updated.id);
  return ok(res, { evaluation: evaluationDto(updated) });
});
