export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");

const Joi = require("joi");
const Complaint = require("../../models/complaint.model");
const AccountAdmin = require("../../models/account-admin.model");
const Order = require("../../models/order.model");
const operations = require("../../helpers/operations.helper");

const complaintStatuses = ["pending", "processing", "resolved", "rejected"];
const complaintPriorities = ["low", "normal", "high", "urgent"];
const statusTransitions = {
  pending: ["processing", "rejected"],
  processing: ["resolved", "rejected"],
  resolved: ["processing"],
  rejected: ["processing"]
};

module.exports.get = defineHandler(async (req, res) => {
  const status = String(req.query.status || "all");
  const priority = String(req.query.priority || "all");
  const keyword = String(req.query.keyword || "").trim().slice(0, 100);
  const page = Number(req.query.page || 1);
  if(!["all", ...complaintStatuses].includes(status) ||
    !["all", ...complaintPriorities].includes(priority)) {
    return fail(res, "Trạng thái không hợp lệ.");
  }
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000) {
    return fail(res, "Trang không hợp lệ.");
  }
  const baseFilter: Record<string, unknown> = {};
  if(priority !== "all") baseFilter.priority = priority;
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
  const [items, total, pending, processing, resolved, rejected, accounts] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 30).limit(30).lean(),
    Complaint.countDocuments(filter),
    Complaint.countDocuments({ ...baseFilter, status: "pending" }),
    Complaint.countDocuments({ ...baseFilter, status: "processing" }),
    Complaint.countDocuments({ ...baseFilter, status: "resolved" }),
    Complaint.countDocuments({ ...baseFilter, status: "rejected" }),
    AccountAdmin.find({ status: "active", deleted: false }).select("fullName").sort({ fullName: 1 }).lean()
  ]);
  const orderIds = [...new Set(items.map(item => item.orderId))];
  const orders = orderIds.length
    ? await Order.find({ _id: { $in: orderIds } }).select("code fullName phone").lean()
    : [];
  const orderById = new Map<string, any>();
  for(const item of orders as any[]) orderById.set(String(item._id), item);
  const assignedIds = [...new Set(items.map(item => String(item.assignedTo || "")))].filter(Boolean);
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
      customerName: order?.fullName || item.customerNameSnapshot || "Khách hàng",
      customerPhone: order?.phone || item.customerPhoneSnapshot || "",
      subject: item.subject,
      content: item.content,
      status: item.status,
      priority: item.priority || "normal",
      priorityName: { low: "Thấp", normal: "Bình thường", high: "Cao", urgent: "Khẩn cấp" }[item.priority || "normal"],
      assignedTo: item.assignedTo || "",
      assigneeName: assignee?.fullName || "Chưa phân công",
      dueAt: item.dueAt || null,
      overdue: !["resolved", "rejected"].includes(item.status) && !!item.dueAt && new Date(item.dueAt).getTime() < now,
      resolvedAt: item.resolvedAt || null,
      isDemo: !!item.isDemo,
      response: item.response || "",
      version: item.version || 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      history: (item.history || []).map(event => ({
        status: event.status,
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
      counts: { pending, processing, resolved, rejected },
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
    priority: Joi.string().valid(...complaintPriorities),
    assignedTo: Joi.string().pattern(/^(|[a-f0-9]{24})$/i),
    dueAt: Joi.date().iso(),
    response: Joi.string().trim().max(3000).allow(""),
    version: Joi.number().integer().min(0).required()
  }).min(2).validate(req.body);
  if(error || (["resolved", "rejected"].includes(value?.status) && !String(value?.response || "").trim())) {
    return fail(res, "Cần trạng thái và nội dung phản hồi hợp lệ.");
  }
  const current = await Complaint.findById(req.params.id);
  if(!current) return fail(res, "Không tìm thấy khiếu nại.", 404);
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
  if(value.priority !== undefined) set.priority = value.priority;
  if(value.dueAt !== undefined) set.dueAt = new Date(value.dueAt);
  if(current.status === "pending" && value.status === "processing" && !current.firstResponseAt) {
    set.firstResponseAt = new Date();
  }
  if(["resolved", "rejected"].includes(value.status) && value.status !== current.status) set.resolvedAt = new Date();
  if(value.status === "processing" && ["resolved", "rejected"].includes(current.status)) set.resolvedAt = null;
  const action = value.status !== current.status
    ? value.status === "processing" && ["resolved", "rejected"].includes(current.status) ? "reopened" : "status_changed"
    : value.assignedTo !== undefined && value.assignedTo !== current.assignedTo
      ? "assigned"
      : value.priority !== undefined && value.priority !== current.priority ? "priority_changed" : "updated";
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await Complaint.findOneAndUpdate({
        _id: current.id,
        version: value.version,
        status: current.status
      }, {
        $set: set,
        $inc: { version: 1 },
        $push: { history: { status: value.status, response: value.response || "", actor: req.account.id, at: new Date() } }
      }, { new: true, session });
      if(!updated) return;
      await operations.auditChange({
        action: "complaint." + action,
        actor: req.account.id,
        entityType: "complaint",
        entityId: updated.id,
        before: { status: current.status, priority: current.priority, assignedTo: current.assignedTo, dueAt: current.dueAt, version: current.version },
        after: { status: updated.status, priority: updated.priority, assignedTo: updated.assignedTo, dueAt: updated.dueAt, version: updated.version },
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

