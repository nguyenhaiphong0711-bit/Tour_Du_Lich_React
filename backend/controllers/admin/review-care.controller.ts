export {};
const mongoose = require("mongoose");
const Joi = require("joi");
const ReviewCareCase = require("../../models/review-care-case.model");
const AccountAdmin = require("../../models/account-admin.model");
const operations = require("../../helpers/operations.helper");
const { contextDto } = require("../../src/helpers/dto");

const statusNames = {
  new: "Mới tiếp nhận",
  in_progress: "Đang chăm sóc",
  resolved: "Đã xử lý",
  closed: "Đã đóng"
};

const priorityNames = {
  low: "Thấp",
  normal: "Bình thường",
  high: "Cao",
  urgent: "Khẩn cấp"
};

const transitionAllowed = {
  new: ["in_progress", "closed"],
  in_progress: ["resolved", "closed"],
  resolved: ["in_progress", "closed"],
  closed: ["in_progress"]
};

module.exports.get = async (req: TourRequest, res: TourResponse) => {
  const status = String(req.query.status || "all");
  const priority = String(req.query.priority || "all");
  const keyword = String(req.query.keyword || "").trim().slice(0, 100);
  const requestedPage = Number.parseInt(String(req.query.page || "1"), 10);
  if(!["all", ...Object.keys(statusNames)].includes(status) ||
    !["all", ...Object.keys(priorityNames)].includes(priority) ||
    !Number.isSafeInteger(requestedPage) || requestedPage < 1 || requestedPage > 100000) {
    return res.status(400).json({ code: "error", message: "Bộ lọc chăm sóc đánh giá không hợp lệ." });
  }

  const baseFilter: Record<string, unknown> = {};
  if(priority !== "all") baseFilter.priority = priority;
  if(keyword) {
    const escapedKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = new RegExp(escapedKeyword, "i");
    baseFilter.$or = [
      { customerName: expression },
      { targetTitle: expression },
      { reviewContent: expression },
      { orderId: expression }
    ];
  }
  const filter: Record<string, unknown> = { ...baseFilter };
  if(status !== "all") filter.status = status;

  const pageSize = 20;
  const [total, newCount, inProgressCount, resolvedCount, closedCount, accounts] = await Promise.all([
    ReviewCareCase.countDocuments(filter),
    ReviewCareCase.countDocuments({ ...baseFilter, status: "new" }),
    ReviewCareCase.countDocuments({ ...baseFilter, status: "in_progress" }),
    ReviewCareCase.countDocuments({ ...baseFilter, status: "resolved" }),
    ReviewCareCase.countDocuments({ ...baseFilter, status: "closed" }),
    AccountAdmin.find({ status: "active", deleted: false }).select("fullName").sort({ fullName: 1 }).lean()
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pages);
  const cases = await ReviewCareCase.find(filter)
    .sort({ dueAt: 1, createdAt: -1, _id: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize)
    .lean();
  const assignedIds = [...new Set(cases.map(item => String(item.assignedTo || "")))].filter(Boolean);
  const assignedAccounts = assignedIds.length
    ? await AccountAdmin.find({ _id: { $in: assignedIds }, status: "active", deleted: false }).select("fullName").lean()
    : [];
  const assignedById = new Map<string, any>(assignedAccounts.map(item => [String(item._id), item]));
  const now = Date.now();

  return res.json({
    code: "success",
    data: {
      ...contextDto(res.locals),
      pageTitle: "Chăm sóc đánh giá thấp",
      cases: cases.map(item => {
        const assignee = assignedById.get(String(item.assignedTo || ""));
        return {
          id: String(item._id),
          reviewId: String(item.reviewId),
          orderId: item.orderId,
          customerId: item.customerId,
          customerName: item.customerName,
          targetTitle: item.targetTitle,
          triggerRating: item.triggerRating,
          reviewRating: item.reviewRating,
          reviewContent: item.reviewContent,
          status: item.status,
          statusName: statusNames[item.status],
          priority: item.priority,
          priorityName: priorityNames[item.priority],
          assignedTo: item.assignedTo || "",
          assigneeName: assignee?.fullName || "Chưa phân công",
          dueAt: item.dueAt,
          overdue: !["resolved", "closed"].includes(item.status) && new Date(item.dueAt).getTime() < now,
          resolution: item.resolution || "",
          version: item.version || 0,
          isDemo: !!item.isDemo,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          history: (item.history || []).map(event => ({
            action: event.action,
            actor: event.actor,
            note: event.note || "",
            at: event.at || null
          }))
        };
      }),
      accounts: accounts.map(item => ({ id: String(item._id), fullName: item.fullName })),
      counts: { new: newCount, inProgress: inProgressCount, resolved: resolvedCount, closed: closedCount },
      total,
      page,
      pages,
      pageSize
    }
  });
};

module.exports.patchById = async (req: TourRequest, res: TourResponse) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy hồ sơ chăm sóc." });
  }
  const schema = Joi.object({
    status: Joi.string().valid("new", "in_progress", "resolved", "closed"),
    priority: Joi.string().valid("low", "normal", "high", "urgent"),
    assignedTo: Joi.string().pattern(/^(|[a-f0-9]{24})$/i),
    note: Joi.string().trim().max(1000).allow(""),
    resolution: Joi.string().trim().max(2000).allow(""),
    version: Joi.number().integer().min(0).required()
  }).min(2);
  const { error, value } = schema.validate(req.body, { convert: false });
  if(error) {
    return res.status(400).json({ code: "error", message: "Vui lòng kiểm tra lại nội dung cập nhật." });
  }

  const current = await ReviewCareCase.findById(req.params.id);
  if(!current) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy hồ sơ chăm sóc." });
  }
  if(value.status && value.status !== current.status && !transitionAllowed[current.status]?.includes(value.status)) {
    return res.status(409).json({ code: "error", message: "Trạng thái hiện tại không cho phép thao tác này." });
  }
  if(value.status === "resolved" && !String(value.resolution || value.note || current.resolution || "").trim()) {
    return res.status(400).json({ code: "error", message: "Cần ghi rõ kết quả trước khi đánh dấu đã xử lý." });
  }

  const actorId = String(req.account.id);
  if(value.assignedTo) {
    const assignee = await AccountAdmin.exists({ _id: value.assignedTo, status: "active", deleted: false });
    if(!assignee) {
      return res.status(400).json({ code: "error", message: "Nhân viên được chọn không còn hoạt động." });
    }
  }

  const update: Record<string, unknown> = {};
  if(value.status !== undefined) update.status = value.status;
  if(value.priority !== undefined) update.priority = value.priority;
  if(value.assignedTo !== undefined) update.assignedTo = value.assignedTo;
  if(value.resolution !== undefined) update.resolution = value.resolution;
  if(value.status === "resolved" && value.resolution === undefined) update.resolution = value.note;
  const action = value.status && value.status !== current.status
    ? "status_changed"
    : value.assignedTo !== undefined && value.assignedTo !== current.assignedTo
      ? "assigned"
      : value.priority !== undefined && value.priority !== current.priority
        ? "priority_changed"
        : "note_added";
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await ReviewCareCase.findOneAndUpdate({
        _id: current.id,
        version: value.version,
        status: current.status
      }, {
        $set: update,
        $inc: { version: 1 },
        $push: {
          history: {
            action,
            actor: actorId,
            note: String(value.note || "").trim(),
            at: new Date()
          }
        }
      }, { new: true, session });
      if(updated) {
        await operations.auditChange({
          action: "review-care." + action,
          actor: actorId,
          entityType: "review-care",
          entityId: updated.id,
          before: { status: current.status, priority: current.priority, assignedTo: current.assignedTo, version: current.version },
          after: { status: updated.status, priority: updated.priority, assignedTo: updated.assignedTo, version: updated.version },
          session
        });
      }
    });
  } finally {
    await session.endSession();
  }
  if(!updated) {
    return res.status(409).json({ code: "error", message: "Hồ sơ vừa được cập nhật ở nơi khác. Vui lòng tải lại." });
  }

  return res.json({ code: "success", data: { id: updated.id, status: updated.status, version: updated.version } });
};
