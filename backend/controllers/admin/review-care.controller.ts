export {};
const mongoose = require("mongoose");
const Joi = require("joi");
const ReviewCareCase = require("../../models/review-care-case.model");
const Complaint = require("../../models/complaint.model");
const Order = require("../../models/order.model");
const AccountAdmin = require("../../models/account-admin.model");
const operations = require("../../helpers/operations.helper");
const complaintController = require("../client/complaint.controller");
const { contextDto } = require("../../src/helpers/dto");

const statusNames = {
  new: "Mới tiếp nhận",
  watch: "Theo dõi",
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
  watch: ["new", "closed"],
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
  const [total, newCount, watchCount, inProgressCount, resolvedCount, closedCount, accounts] = await Promise.all([
    ReviewCareCase.countDocuments(filter),
    ReviewCareCase.countDocuments({ ...baseFilter, status: "new" }),
    ReviewCareCase.countDocuments({ ...baseFilter, status: "watch" }),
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
      pageTitle: "Chăm sóc và theo dõi đánh giá",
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
          overdue: !["resolved", "closed", "watch"].includes(item.status) && !!item.dueAt && new Date(item.dueAt).getTime() < now,
          resolution: item.resolution || "",
          complaintId: item.complaintId || "",
          version: item.version || 0,
          isDemo: !!item.isDemo,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          history: (item.history || []).map(event => ({
            action: event.action,
            actor: event.actor,
            note: event.note || "",
            contactChannel: event.contactChannel || "",
            contactOutcome: event.contactOutcome || "",
            at: event.at || null
          }))
        };
      }),
      accounts: accounts.map(item => ({ id: String(item._id), fullName: item.fullName })),
      counts: { new: newCount, watch: watchCount, inProgress: inProgressCount, resolved: resolvedCount, closed: closedCount },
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
    status: Joi.string().valid("new", "watch", "in_progress", "resolved", "closed"),
    priority: Joi.string().valid("low", "normal", "high", "urgent"),
    assignedTo: Joi.string().pattern(/^(|[a-f0-9]{24})$/i),
    note: Joi.string().trim().max(1000).allow(""),
    contact: Joi.object({
      channel: Joi.string().valid("phone", "email", "chat", "other").required(),
      outcome: Joi.string().valid("reached", "no_answer", "callback", "complaint", "other").required(),
      note: Joi.string().trim().max(1000).allow("").default("")
    }),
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
  const action = value.contact
    ? "contact_logged"
    : value.status && value.status !== current.status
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
            note: String(value.contact?.note ?? value.note ?? "").trim(),
            contactChannel: value.contact?.channel || "",
            contactOutcome: value.contact?.outcome || "",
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

module.exports.convertToComplaint = async (req: TourRequest, res: TourResponse) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy hồ sơ chăm sóc." });
  }
  const { error, value } = Joi.object({
    version: Joi.number().integer().min(0).required()
  }).validate(req.body, { convert: false });
  if(error) {
    return res.status(400).json({ code: "error", message: "Phiên bản hồ sơ không hợp lệ." });
  }
  const current = await ReviewCareCase.findById(req.params.id);
  if(!current) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy hồ sơ chăm sóc." });
  }
  if(current.isDemo) {
    return res.status(409).json({ code: "error", message: "Không thể chuyển dữ liệu mẫu thành khiếu nại thật." });
  }
  const existing = await Complaint.findOne({ sourceReviewCareId: String(current.id) }).select("_id").lean();
  if(existing) {
    return res.json({ code: "success", data: { complaintId: String(existing._id), reused: true } });
  }

  const order = await Order.findById(current.orderId).select("code phone").lean();
  const complaintCode = await complaintController.nextComplaintCode();
  const session = await mongoose.startSession();
  let complaint;
  let reused = false;
  try {
    await session.withTransaction(async () => {
      const duplicate = await Complaint.findOne({ sourceReviewCareId: String(current.id) }).session(session);
      if(duplicate) {
        complaint = duplicate;
        reused = true;
        return;
      }
      const fresh = await ReviewCareCase.findOne({
        _id: current.id,
        version: value.version
      }).session(session);
      if(!fresh) {
        const conflict = new Error("Hồ sơ vừa được cập nhật. Vui lòng tải lại.");
        (conflict as Error & { status?: number }).status = 409;
        throw conflict;
      }
      const created = await Complaint.create([{
        customerId: fresh.customerId,
        orderId: fresh.orderId,
        code: complaintCode,
        category: "other",
        orderCodeSnapshot: order?.code || "",
        customerNameSnapshot: fresh.customerName,
        customerPhoneSnapshot: order?.phone || "",
        subject: `Hỗ trợ trải nghiệm tour: ${fresh.targetTitle}`.slice(0, 120),
        content: `Khách phản ánh qua đánh giá tour: ${fresh.reviewContent}`.slice(0, 3000),
        status: "pending",
        priority: fresh.priority,
        assignedTo: fresh.assignedTo || String(req.account.id),
        dueAt: fresh.dueAt || undefined,
        sourceReviewCareId: String(fresh.id),
        history: [{ status: "pending", actor: String(req.account.id), response: "", at: new Date() }],
        version: 0
      }], { session });
      complaint = created[0];
      const updated = await ReviewCareCase.findOneAndUpdate({
        _id: fresh.id,
        version: value.version,
        complaintId: ""
      }, {
        $set: { complaintId: String(complaint.id) },
        $inc: { version: 1 },
        $push: {
          history: {
            action: "converted_to_complaint",
            actor: String(req.account.id),
            note: `Đã chuyển thành khiếu nại ${String(complaint.id)}.`,
            at: new Date()
          }
        }
      }, { new: true, session });
      if(!updated) {
        const conflict = new Error("Hồ sơ vừa được cập nhật. Vui lòng tải lại.");
        (conflict as Error & { status?: number }).status = 409;
        throw conflict;
      }
      await operations.auditChange({
        action: "review-care.converted_to_complaint",
        actor: req.account.id,
        entityType: "review-care",
        entityId: updated.id,
        before: { complaintId: current.complaintId || "", version: current.version },
        after: { complaintId: updated.complaintId, version: updated.version },
        session
      });
    });
  } catch(error) {
    if((error as { code?: number }).code === 11000) {
      const duplicate = await Complaint.findOne({ sourceReviewCareId: String(current.id) }).select("_id").lean();
      if(duplicate) {
        return res.json({ code: "success", data: { complaintId: String(duplicate._id), reused: true } });
      }
    }
    if((error as { status?: number }).status === 409) {
      return res.status(409).json({ code: "error", message: error.message });
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return res.status(reused ? 200 : 201).json({ code: "success", data: { complaintId: String(complaint.id), reused } });
};
