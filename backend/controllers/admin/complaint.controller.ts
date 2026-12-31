export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");

const Joi = require("joi");
const Complaint = require("../../models/complaint.model");
const AccountAdmin = require("../../models/account-admin.model");
const Role = require("../../models/role.model");
const Order = require("../../models/order.model");
const operations = require("../../helpers/operations.helper");

const complaintStatuses = ["pending", "processing", "resolved", "rejected"];
const complaintPriorities = ["low", "normal", "medium", "high", "urgent"];
const complaintCategories = ["hotel", "transport", "service", "guide", "itinerary", "other"];
const categoryNames = {
  hotel: "Khách sạn",
  transport: "Xe và phương tiện",
  service: "Dịch vụ",
  guide: "Hướng dẫn viên",
  itinerary: "Lịch trình",
  other: "Khác"
};
const priorityNames = {
  low: "Thấp",
  normal: "Trung bình",
  medium: "Trung bình",
  high: "Cao",
  urgent: "Khẩn cấp"
};
const slaHours = { low: 72, normal: 48, medium: 48, high: 24, urgent: 4 };
const statusTransitions = {
  pending: ["processing", "rejected"],
  processing: ["resolved", "rejected"],
  resolved: ["processing"],
  rejected: ["processing"]
};

module.exports.get = defineHandler(async (req, res) => {
  const status = String(req.query.status || "all");
  const priority = String(req.query.priority || "all");
  const category = String(req.query.category || "all");
  const keyword = String(req.query.keyword || "").trim().slice(0, 100);
  const page = Number(req.query.page || 1);
  if(!["all", ...complaintStatuses].includes(status) ||
    !["all", ...complaintPriorities].includes(priority) ||
    !["all", ...complaintCategories].includes(category)) {
    return fail(res, "Trạng thái không hợp lệ.");
  }
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000) {
    return fail(res, "Trang không hợp lệ.");
  }
  const baseFilter: Record<string, unknown> = {};
  if(priority !== "all") {
    baseFilter.priority = priority === "medium" ? { $in: ["medium", "normal"] } : priority;
  }
  if(category !== "all") baseFilter.category = category;
  if(keyword) {
    const escapedKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = new RegExp(escapedKeyword, "i");
    const matchingOrders = await Order.find({
      $or: [
        { code: expression },
        { fullName: expression },
        { phone: expression }
      ]
    }).select("_id").lean();
    baseFilter.$or = [
      { code: expression },
      { subject: expression },
      { content: expression },
      { orderCodeSnapshot: expression },
      { customerNameSnapshot: expression },
      { customerPhoneSnapshot: expression },
      { orderId: expression },
      ...(matchingOrders.length ? [{ orderId: { $in: matchingOrders.map(item => String(item._id)) } }] : [])
    ];
  }
  const filter: Record<string, unknown> = { ...baseFilter };
  if(status !== "all") filter.status = status;
  const [items, total, pending, processing, resolved, rejected, accounts, summaryRows, resolutionRows] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 30).limit(30).lean(),
    Complaint.countDocuments(filter),
    Complaint.countDocuments({ ...baseFilter, status: "pending" }),
    Complaint.countDocuments({ ...baseFilter, status: "processing" }),
    Complaint.countDocuments({ ...baseFilter, status: "resolved" }),
    Complaint.countDocuments({ ...baseFilter, status: "rejected" }),
    AccountAdmin.find({ status: "active", deleted: false }).select("fullName role").sort({ fullName: 1 }).lean(),
    Complaint.aggregate([
      { $match: { isDemo: { $ne: true } } },
      { $group: {
        _id: null,
        openCount: { $sum: { $cond: [{ $in: ["$status", ["pending", "processing"]] }, 1, 0] } },
        overdueCount: { $sum: { $cond: [{ $and: [
          { $in: ["$status", ["pending", "processing"]] },
          { $eq: [{ $type: "$dueAt" }, "date"] },
          { $lt: ["$dueAt", new Date()] }
        ] }, 1, 0] } }
      } }
    ]),
    Complaint.aggregate([
      { $match: { isDemo: { $ne: true }, status: { $in: ["resolved", "rejected"] }, resolvedAt: { $type: "date" } } },
      { $group: { _id: null, averageHours: { $avg: { $divide: [{ $subtract: ["$resolvedAt", "$createdAt"] }, 3600000] } } } }
    ])
  ]);
  const managerRoles = await Role.find({ deleted: { $ne: true }, permissions: "setting-manage" }).select("_id").lean();
  const escalationAccounts = managerRoles.length
    ? accounts.filter(item => managerRoles.some(role => String(role._id) === String(item.role)))
    : [];
  const orderIds = [...new Set(items.map(item => item.orderId))];
  const orders = orderIds.length
    ? await Order.find({ _id: { $in: orderIds } }).select("code fullName phone").lean()
    : [];
  const orderById = new Map<string, any>();
  for(const item of orders as any[]) orderById.set(String(item._id), item);
  const assignedIds = [...new Set(items.flatMap(item => [
    String(item.assignedTo || ""),
    String(item.escalatedTo || ""),
    ...(item.internalNotes || []).map(note => String(note.actor || ""))
  ]))].filter(Boolean);
  const assignedAccounts = assignedIds.length
    ? await AccountAdmin.find({ _id: { $in: assignedIds }, status: "active", deleted: false }).select("fullName").lean()
    : [];
  const assignedById = new Map<string, any>(assignedAccounts.map(item => [String(item._id), item]));
  const now = Date.now();
  const safeItems = items.map(item => {
    const order = orderById.get(String(item.orderId));
    const assignee = assignedById.get(String(item.assignedTo || ""));
    return {
      id: String(item._id),
      orderId: item.orderId,
      orderCode: order?.code || item.orderCodeSnapshot || "",
      code: item.code || "",
      customerName: order?.fullName || item.customerNameSnapshot || "Khách hàng",
      customerPhone: order?.phone || item.customerPhoneSnapshot || "",
      subject: item.subject,
      content: item.content,
      category: item.category || "other",
      categoryName: categoryNames[item.category || "other"],
      status: item.status,
      priority: item.priority === "normal" ? "medium" : item.priority || "medium",
      priorityName: priorityNames[item.priority || "medium"],
      assignedTo: item.assignedTo || "",
      assigneeName: assignee?.fullName || "Chưa phân công",
      dueAt: item.dueAt || null,
      overdue: !["resolved", "rejected"].includes(item.status) && !!item.dueAt && new Date(item.dueAt).getTime() < now,
      resolvedAt: item.resolvedAt || null,
      isDemo: !!item.isDemo,
      response: item.response || "",
      internalNotes: (item.internalNotes || []).map(note => ({
        actor: String(note.actor || ""),
        actorName: assignedById.get(String(note.actor || ""))?.fullName || "Nhân viên",
        note: note.note || "",
        at: note.at || null
      })),
      escalatedTo: item.escalatedTo || "",
      escalatedToName: assignedById.get(String(item.escalatedTo || ""))?.fullName || "",
      escalatedBy: item.escalatedBy || "",
      escalationReason: item.escalationReason || "",
      escalatedAt: item.escalatedAt || null,
      version: item.version || 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      history: (item.history || []).map(event => ({
        status: event.status,
        action: event.action || "",
        response: event.response || "",
        actor: event.actor || "",
        at: event.at || null
      }))
    };
  });
  res.json({
    code: "success",
    data: {
      items: safeItems,
      accounts: accounts.map(item => ({ id: String(item._id), fullName: item.fullName })),
      escalationAccounts: escalationAccounts.map(item => ({ id: String(item._id), fullName: item.fullName })),
      counts: { pending, processing, resolved, rejected },
      metrics: {
        openCount: summaryRows[0]?.openCount || 0,
        overdueCount: summaryRows[0]?.overdueCount || 0,
        overdueRate: summaryRows[0]?.openCount
          ? Number((summaryRows[0].overdueCount * 100 / summaryRows[0].openCount).toFixed(1))
          : 0,
        averageHours: resolutionRows[0]?.averageHours == null
          ? 0
          : Number(resolutionRows[0].averageHours.toFixed(1))
      },
      total,
      page,
      pageSize: 30
    }
  });
});

module.exports.patchById = defineHandler(async (req, res) => {
  const mongoose = require("mongoose");
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const { error, value } = Joi.object({
    status: Joi.string().valid(...complaintStatuses).required(),
    category: Joi.string().valid(...complaintCategories),
    priority: Joi.string().valid(...complaintPriorities),
    assignedTo: Joi.string().pattern(/^(|[a-f0-9]{24})$/i),
    dueAt: Joi.date().iso(),
    response: Joi.string().trim().max(3000).allow(""),
    internalNote: Joi.string().trim().max(1000).allow(""),
    version: Joi.number().integer().min(0).required()
  }).min(2).validate(req.body);
  if(error) {
    return fail(res, "Cần trạng thái và nội dung phản hồi hợp lệ.");
  }
  const current = await Complaint.findById(req.params.id);
  if(!current) return fail(res, "Không tìm thấy khiếu nại.", 404);
  if(value.status !== current.status && ["resolved", "rejected"].includes(value.status) && !String(value.response || "").trim()) {
    return fail(res, "Cần trạng thái và nội dung phản hồi hợp lệ.");
  }
  if(value.status !== current.status && !statusTransitions[current.status]?.includes(value.status)) {
    return fail(res, "Trạng thái hiện tại không cho phép thao tác.", 409);
  }
  if(value.assignedTo) {
    const assignee = await AccountAdmin.exists({ _id: value.assignedTo, status: "active", deleted: false });
    if(!assignee) return fail(res, "Nhân viên được chọn không còn hoạt động.");
  }
  const response = value.response === undefined || (value.status === "processing" && !value.response.trim())
    ? current.response || ""
    : value.response;
  const set: Record<string, unknown> = {
    status: value.status,
    response,
    assignedTo: value.assignedTo !== undefined ? value.assignedTo : current.assignedTo || req.account.id
  };
  if(value.category !== undefined) set.category = value.category;
  if(value.priority !== undefined) set.priority = value.priority;
  if(value.dueAt !== undefined) set.dueAt = new Date(value.dueAt);
  else if(value.priority !== undefined && value.priority !== current.priority) {
    const severity = value.priority === "normal" ? "medium" : value.priority;
    set.dueAt = new Date(Date.now() + (slaHours[severity] || slaHours.medium) * 60 * 60 * 1000);
  }
  if(current.status === "pending" && value.status === "processing" && !current.firstResponseAt) {
    set.firstResponseAt = new Date();
  }
  if(["resolved", "rejected"].includes(value.status) && value.status !== current.status) set.resolvedAt = new Date();
  if(value.status === "processing" && ["resolved", "rejected"].includes(current.status)) set.resolvedAt = null;
  const action = value.status !== current.status
    ? value.status === "processing" && ["resolved", "rejected"].includes(current.status) ? "reopened" : "status_changed"
    : value.internalNote?.trim() ? "internal_note_added"
    : value.category !== undefined && value.category !== current.category ? "category_changed"
    : value.assignedTo !== undefined && value.assignedTo !== current.assignedTo
      ? "assigned"
      : value.priority !== undefined && value.priority !== current.priority ? "priority_changed" : "updated";
  const push: Record<string, unknown> = {
    history: {
      status: value.status,
      action,
      response: value.response || "",
      actor: req.account.id,
      at: new Date()
    }
  };
  if(value.internalNote?.trim()) {
    push.internalNotes = { actor: String(req.account.id), note: value.internalNote.trim(), at: new Date() };
  }
  const update = { $set: set, $inc: { version: 1 }, $push: push };
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await Complaint.findOneAndUpdate({
        _id: current.id,
        version: value.version,
        status: current.status
      }, update, { new: true, session });
      if(!updated) return;
      await operations.auditChange({
        action: "complaint." + action,
        actor: req.account.id,
        entityType: "complaint",
        entityId: updated.id,
        before: { status: current.status, category: current.category, priority: current.priority, assignedTo: current.assignedTo, dueAt: current.dueAt, version: current.version },
        after: { status: updated.status, category: updated.category, priority: updated.priority, assignedTo: updated.assignedTo, dueAt: updated.dueAt, version: updated.version },
        session
      });
      if(!updated.isDemo && (value.status !== current.status || response !== current.response)) {
        await require("../../helpers/travel-notice.helper").create(
          updated.customerId,
          updated.id + ":complaint:" + updated.version,
          action === "reopened" ? "Khiếu nại được mở lại" : "Cập nhật khiếu nại",
          updated.subject + " · " + value.status,
          session
        );
      }
    });
  } finally {
    await session.endSession();
  }
  if(!updated) return fail(res, "Khiếu nại đã được cập nhật. Vui lòng tải lại.", 409);
  res.json({ code: "success", data: updated });
});

module.exports.escalateById = defineHandler(async (req, res) => {
  const mongoose = require("mongoose");
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const { error, value } = Joi.object({
    toAccountId: Joi.string().pattern(/^[a-f0-9]{24}$/i).required(),
    reason: Joi.string().trim().min(10).max(1000).required(),
    version: Joi.number().integer().min(0).required()
  }).validate(req.body, { convert: false });
  if(error) return fail(res, "Vui lòng chọn quản lý và ghi rõ lý do chuyển cấp.");
  const current = await Complaint.findById(req.params.id);
  if(!current) return fail(res, "Không tìm thấy khiếu nại.", 404);
  if(!["pending", "processing"].includes(current.status)) {
    return fail(res, "Chỉ có thể chuyển cấp khiếu nại đang mở.", 409);
  }
  const manager = await AccountAdmin.findOne({ _id: value.toAccountId, status: "active", deleted: false }).select("_id role").lean();
  const managerRole = manager
    ? await Role.exists({ _id: manager.role, deleted: { $ne: true }, permissions: "setting-manage" })
    : null;
  if(!manager || !managerRole) return fail(res, "Người nhận chuyển cấp không có quyền quản lý.");
  if(current.escalatedTo === String(manager._id)) return fail(res, "Khiếu nại đã được chuyển tới quản lý này.", 409);

  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await Complaint.findOneAndUpdate({
        _id: current.id,
        version: value.version,
        status: current.status
      }, {
        $set: {
          assignedTo: String(manager._id),
          escalatedTo: String(manager._id),
          escalatedBy: String(req.account.id),
          escalationReason: value.reason,
          escalatedAt: new Date()
        },
        $inc: { version: 1 },
        $push: { history: {
          status: current.status,
          action: "escalated",
          actor: String(req.account.id),
          response: "",
          at: new Date()
        } }
      }, { new: true, session });
      if(updated) {
        await operations.auditChange({
          action: "complaint.escalated",
          actor: req.account.id,
          entityType: "complaint",
          entityId: updated.id,
          before: { assignedTo: current.assignedTo || "", escalatedTo: current.escalatedTo || "", version: current.version },
          after: { assignedTo: updated.assignedTo, escalatedTo: updated.escalatedTo, escalationReason: updated.escalationReason, version: updated.version },
          session
        });
      }
    });
  } finally {
    await session.endSession();
  }
  if(!updated) return fail(res, "Khiếu nại vừa được cập nhật. Vui lòng tải lại.", 409);
  await operations.publishComplaintEscalation(req.app, updated);
  return res.json({ code: "success", data: { id: updated.id, escalatedTo: updated.escalatedTo, version: updated.version } });
});

