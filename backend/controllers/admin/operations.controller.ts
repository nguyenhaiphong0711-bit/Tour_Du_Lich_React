export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");

const mongoose = require("mongoose");
const Joi = require("joi");
const Order = require("../../models/order.model");
const AdminNotification = require("../../models/admin-notification.model");
const { Customer, Audit, Refund, Mail, Passenger } = require("../../models/operations.model");
const AccountAdmin = require("../../models/account-admin.model");
const operations = require("../../helpers/operations.helper");
const { escapeRegex } = require("../../helpers/data.helper");
const refundPolicy = require("../../helpers/refund-policy.helper");
const { contextDto } = require("../../src/helpers/dto");

const validId = id => mongoose.isValidObjectId(id);
const reply = (res, data) => res.json({ code: "success", data: { ...contextDto(res.locals), ...data } });

// Quyền vận hành được kiểm tra trước khi truy cập khiếu nại.

module.exports.middleware1 = defineHandler((req, res, next) => {
  if(!req.permissions.includes("operations-manage") && !req.permissions.includes("setting-manage")) {
    return res.status(403).json({ code: "error", message: "Bạn không có quyền quản lý vận hành." });
  }
  next();
});

module.exports.getCustomerById = defineHandler(async (req, res) => {
  const phone = req.params.phone;
  const page = Number(req.query.page || 1);
  const pageSize = 20;
  const canViewFinance = ["finance-reconcile", "business-manage", "setting-manage"].some(permission =>
    req.permissions.includes(permission)
  );
  if(!/^0[0-9]{9}$/.test(phone)) return fail(res, "Số điện thoại không hợp lệ.");
  if(!Number.isSafeInteger(page) || page < 1 || page > 100000) {
    return fail(res, "Trang lịch sử không hợp lệ.");
  }

  const [profile, linkedAccounts] = await Promise.all([
    Customer.findOne({ phone })
      .select("phone name preferences notes followUpAt followUpStatus pipelineStage source estimatedValue lastContactAt pipelineHistory version isDemo"),
    require("../../models/customer-account.model").find({ phone }).select("_id")
  ]);
  const customerIds = linkedAccounts.map(customer => String(customer.id));
  const orderFilter = {
    deleted: false,
    $or: [
      { phone },
      ...(customerIds.length ? [{ customerId: { $in: customerIds } }] : [])
    ]
  };
  const [orders, total] = await Promise.all([
    Order.find(orderFilter)
      .select("code fullName phone status createdAt items " + (canViewFinance ? "total paymentStatus paidAmount" : ""))
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize),
    Order.countDocuments(orderFilter)
  ]);
  const orderDtos = orders.map(order => ({
    id: String(order.id),
    code: order.code,
    fullName: order.fullName,
    phone: order.phone,
    status: order.status,
    createdAt: order.createdAt,
    ...(canViewFinance ? {
      total: order.total || 0,
      paidAmount: order.paidAmount || 0,
      paymentStatus: order.paymentStatus || "unpaid"
    } : {}),
    items: (order.items || []).map(item => ({
      name: item.name || "",
      departureDate: item.departureDate || null,
      quantityAdult: item.quantityAdult || 0,
      quantityChildren: item.quantityChildren || 0,
      quantityBaby: item.quantityBaby || 0
    }))
  }));
  reply(res, {
    profile: profile ? {
      phone: profile.phone,
      name: profile.name || "",
      preferences: profile.preferences || "",
      notes: profile.notes || "",
      followUpAt: profile.followUpAt || null,
      followUpStatus: profile.followUpStatus || "none",
      pipelineStage: profile.pipelineStage || "lead",
      source: profile.source || "other",
      estimatedValue: profile.estimatedValue || 0,
      lastContactAt: profile.lastContactAt || null,
      pipelineHistory: (profile.pipelineHistory || []).map(event => ({
        stage: event.stage,
        actor: String(event.actor || "system"),
        at: event.at || null
      })),
      version: profile.version || 0,
      isDemo: !!profile.isDemo
    } : null,
    orders: orderDtos,
    orderCount: total,
    page,
    pageSize,
    pageCount: Math.ceil(total / pageSize)
  });
});

module.exports.getCustomer360 = defineHandler(async (req, res) => {
  const phone = String(req.params.phone || "");
  const page = Number(req.query.page || 1);
  const pageSize = 20;
  const canOperate = ["operations-manage", "setting-manage"].some(permission =>
    req.permissions.includes(permission)
  );
  const canViewFinance = ["finance-reconcile", "business-manage", "setting-manage"].some(permission =>
    req.permissions.includes(permission)
  );
  if(!canOperate && !canViewFinance) return fail(res, "Bạn không có quyền xem hồ sơ khách hàng.", 403);
  if(!/^0[0-9]{9}$/.test(phone)) return fail(res, "Số điện thoại không hợp lệ.");
  if(!Number.isSafeInteger(page) || page < 1 || page > 100000) {
    return fail(res, "Trang lịch sử không hợp lệ.");
  }

  const CustomerAccount = require("../../models/customer-account.model");
  const [profile, linkedAccounts] = await Promise.all([
    Customer.findOne({ phone }).select("phone name preferences notes followUpAt followUpStatus pipelineStage source estimatedValue lastContactAt pipelineHistory version isDemo owner updatedAt"),
    CustomerAccount.find({ phone }).select("_id fullName pointsSpent")
  ]);
  const customerIds = linkedAccounts.map(item => String(item._id));
  const orderFilter = {
    deleted: false,
    $or: [
      { phone },
      ...(customerIds.length ? [{ customerId: { $in: customerIds } }] : [])
    ]
  };
  const [orderCount, completedTours, pageOrders, relatedOrders] = await Promise.all([
    Order.countDocuments(orderFilter),
    Order.countDocuments({ ...orderFilter, status: "done" }),
    Order.find(orderFilter)
      .select("code fullName phone total paidAmount paymentMethod status paymentStatus paidAt createdAt items")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Order.find(orderFilter)
      .select("_id code total paidAmount paymentMethod status paymentStatus paidAt createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .limit(5000)
      .lean()
  ]);
  const orderIds = relatedOrders.map(item => item._id);
  const orderCodeById = new Map<string, string>(relatedOrders.map(item => [String(item._id), item.code]));
  const safeOrders = pageOrders.map(order => ({
    id: String(order._id),
    code: order.code,
    fullName: order.fullName,
    phone: order.phone,
    status: order.status,
    createdAt: order.createdAt,
    items: (order.items || []).map(item => ({
      name: item.name || "",
      departureDate: item.departureDate || null,
      quantityAdult: item.quantityAdult || 0,
      quantityChildren: item.quantityChildren || 0,
      quantityBaby: item.quantityBaby || 0
    })),
    ...(canViewFinance ? {
      total: order.total || 0,
      paidAmount: order.paidAmount || 0,
      paymentStatus: order.paymentStatus || "unpaid",
      paymentMethod: order.paymentMethod || "",
      paidAt: order.paidAt || null
    } : {})
  }));

  const summary: Record<string, unknown> = {
    totalOrders: orderCount,
    completedTours,
    averageRating: 0,
    reviewCount: 0,
    openComplaints: 0,
    customerAccounts: customerIds.length
  };
  let operationData: Record<string, unknown> = {};
  if(canOperate) {
    const Review = require("../../models/review.model");
    const Complaint = require("../../models/complaint.model");
    const ReviewCareCase = require("../../models/review-care-case.model");
    const Voucher = require("../../models/customer-voucher.model");
    const couponWallet = require("../../helpers/coupon-wallet.helper");
    const loyalty = require("../../helpers/loyalty.helper");
    const reviewFilter = orderIds.length
      ? { verifiedOrderId: { $in: orderIds } }
      : { _id: { $exists: false } };
    const relatedFilter = [
      ...(customerIds.length ? [{ customerId: { $in: customerIds } }] : []),
      ...(orderIds.length ? [{ orderId: { $in: orderIds.map(String) } }] : [])
    ];
    const [balances, pointsHistory, personalVouchers, campaignVouchers, campaignHistory, reviews, reviewStats, openComplaintCount, complaints, careCases, followupAudit, owner] = await Promise.all([
      Promise.all(linkedAccounts.map(account => loyalty.balance(account))),
      Promise.all(linkedAccounts.map(account => loyalty.history(account))),
      customerIds.length
        ? Voucher.find({ customerId: { $in: customerIds } }).select("code percent pointsCost maxDiscount expiresAt usedOrderId reservedOrderId createdAt").sort({ createdAt: -1 }).limit(100).lean()
        : Promise.resolve([]),
      Promise.all(customerIds.map(customerId => couponWallet.list(customerId))),
      Promise.all(customerIds.map(customerId => couponWallet.history(customerId))),
      orderIds.length
        ? Review.find(reviewFilter).select("targetType targetTitle content rating verifiedOrderId createdAt").sort({ createdAt: -1, _id: -1 }).limit(50).lean()
        : Promise.resolve([]),
      orderIds.length
        ? Review.aggregate([
            { $match: { ...reviewFilter, rating: { $type: "number" } } },
            { $group: { _id: null, count: { $sum: 1 }, average: { $avg: "$rating" } } }
          ])
        : Promise.resolve([]),
      relatedFilter.length
        ? Complaint.countDocuments({ isDemo: { $ne: true }, status: { $in: ["pending", "processing"] }, $or: relatedFilter })
        : Promise.resolve(0),
      relatedFilter.length
        ? Complaint.find({ isDemo: { $ne: true }, $or: relatedFilter }).select("code subject category status priority dueAt resolvedAt response createdAt updatedAt orderId orderCodeSnapshot").sort({ createdAt: -1, _id: -1 }).limit(50).lean()
        : Promise.resolve([]),
      relatedFilter.length
        ? ReviewCareCase.find({ isDemo: { $ne: true }, $or: relatedFilter }).select("targetTitle reviewRating reviewContent status priority assignedTo dueAt resolution complaintId createdAt updatedAt orderId").sort({ createdAt: -1, _id: -1 }).limit(50).lean()
        : Promise.resolve([]),
      profile
        ? Audit.find({ entityType: "customer", entityId: phone, action: /^customer\.followup\./ }).select("action actor before after createdAt").sort({ createdAt: -1, _id: -1 }).limit(50).lean()
        : Promise.resolve([]),
      profile?.owner && validId(profile.owner) ? AccountAdmin.findById(profile.owner).select("fullName").lean() : Promise.resolve(null)
    ]);
    const reviewSummary = reviewStats[0] || {};
    summary.averageRating = reviewSummary.average ? Number(reviewSummary.average.toFixed(1)) : 0;
    summary.reviewCount = reviewSummary.count || 0;
    summary.openComplaints = openComplaintCount;
    const now = new Date();
    const personal = personalVouchers.map(item => ({
      id: String(item._id),
      code: item.code,
      percent: item.percent,
      pointsCost: item.pointsCost || 0,
      maxDiscount: item.maxDiscount,
      expiresAt: item.expiresAt,
      used: !!item.usedOrderId,
      reserved: !!item.reservedOrderId,
      available: !item.usedOrderId && !item.reservedOrderId && item.expiresAt > now
    }));
    const campaignList = campaignVouchers.flat();
    const pointBalances = balances.reduce((total, item) => ({
      earned: total.earned + (Number(item.earned) || 0),
      spent: total.spent + (Number(item.spent) || 0),
      available: total.available + (Number(item.available) || 0)
    }), { earned: 0, spent: 0, available: 0 });
    const pointEvents = [...pointsHistory.flat(), ...campaignHistory.flat()]
      .sort((left, right) => new Date(right.createdAt || right.occurredAt).getTime() - new Date(left.createdAt || left.occurredAt).getTime())
      .slice(0, 100);
    summary.availablePoints = pointBalances.available;
    summary.availableVouchers = personal.filter(item => item.available).length + campaignList.filter(item => item.canUse).length;
    const followups = profile?.followUpAt ? [{
      action: profile.followUpStatus || "pending",
      at: profile.followUpAt,
      lastContactAt: profile.lastContactAt || null
    }] : [];
    operationData = {
      profile: profile ? {
        phone: profile.phone,
        name: profile.name || relatedOrders[0]?.fullName || "",
        preferences: profile.preferences || "",
        followUpAt: profile.followUpAt || null,
        followUpStatus: profile.followUpStatus || "none",
        pipelineStage: profile.pipelineStage || "lead",
        source: profile.source || "other",
        estimatedValue: profile.estimatedValue || 0,
        lastContactAt: profile.lastContactAt || null,
        ownerId: profile.owner || "",
        ownerName: owner?.fullName || "",
        pipelineHistory: (profile.pipelineHistory || []).map(event => ({ stage: event.stage, actor: String(event.actor || "system"), at: event.at || null })),
        version: profile.version || 0,
        isDemo: !!profile.isDemo
      } : {
        phone,
        name: relatedOrders[0]?.fullName || "",
        preferences: "",
        followUpAt: null,
        followUpStatus: "none",
        pipelineStage: "lead",
        source: "other",
        estimatedValue: 0,
        lastContactAt: null,
        ownerId: "",
        ownerName: "",
        pipelineHistory: [],
        version: 0,
        isDemo: false
      },
      points: { ...pointBalances, history: pointEvents },
      vouchers: {
        availableCount: summary.availableVouchers,
        personal,
        campaigns: campaignList
      },
      reviews: {
        averageRating: summary.averageRating,
        total: summary.reviewCount,
        items: reviews.map(item => ({
          id: String(item._id),
          targetType: item.targetType,
          targetTitle: item.targetTitle,
          content: item.content,
          rating: item.rating,
          orderCode: orderCodeById.get(String(item.verifiedOrderId)) || "",
          createdAt: item.createdAt
        }))
      },
      complaints: complaints.map(item => ({
        id: String(item._id),
        code: item.code || "",
        subject: item.subject,
        category: item.category || "other",
        status: item.status,
        priority: item.priority || "medium",
        dueAt: item.dueAt || null,
        resolvedAt: item.resolvedAt || null,
        response: item.response || "",
        orderCode: orderCodeById.get(String(item.orderId)) || item.orderCodeSnapshot || "",
        createdAt: item.createdAt
      })),
      careHistory: careCases.map(item => ({
        id: String(item._id),
        targetTitle: item.targetTitle,
        reviewRating: item.reviewRating,
        reviewContent: item.reviewContent,
        status: item.status,
        priority: item.priority,
        assignedTo: item.assignedTo || "",
        dueAt: item.dueAt || null,
        resolution: item.resolution || "",
        complaintId: item.complaintId || "",
        orderCode: orderCodeById.get(String(item.orderId)) || "",
        createdAt: item.createdAt
      })),
      appointments: {
        current: followups,
        history: followupAudit.map(item => ({
          action: item.action,
          actor: item.actor || "",
          before: item.before || null,
          after: item.after || null,
          createdAt: item.createdAt
        }))
      },
      notes: {
        text: profile?.notes || "",
        updatedAt: profile?.updatedAt || null
      }
    };
  }

  if(canViewFinance) {
    const Payment = require("../../models/payment.model");
    const Refund = require("../../models/operations.model").Refund;
    const [paymentRows, refundRows, spendRows] = await Promise.all([
      orderIds.length
        ? Payment.find({ orderId: { $in: orderIds } }).select("orderId provider amount status paidAt createdAt").sort({ createdAt: -1, _id: -1 }).limit(200).lean()
        : Promise.resolve([]),
      orderIds.length
        ? Refund.find({ orderId: { $in: orderIds }, status: "completed" }).select("orderId amount completedAt createdAt").lean()
        : Promise.resolve([]),
      Order.aggregate([
        { $match: orderFilter },
        {
          $lookup: {
            from: Refund.collection.name,
            localField: "_id",
            foreignField: "orderId",
            as: "refundRows"
          }
        },
        {
          $addFields: {
            collectedAmount: {
              $cond: [
                { $gt: [{ $ifNull: ["$paidAmount", 0] }, 0] },
                { $ifNull: ["$paidAmount", 0] },
                { $cond: [{ $eq: ["$paymentStatus", "paid"] }, { $ifNull: ["$total", 0] }, 0] }
              ]
            },
            completedRefundAmount: {
              $sum: {
                $map: {
                  input: "$refundRows",
                  as: "refund",
                  in: {
                    $cond: [
                      { $eq: ["$$refund.status", "completed"] },
                      { $ifNull: ["$$refund.amount", 0] },
                      0
                    ]
                  }
                }
              }
            }
          }
        },
        { $match: { status: { $ne: "cancel" } } },
        {
          $group: {
            _id: null,
            total: {
              $sum: {
                $max: [
                  0,
                  {
                    $subtract: [
                      {
                        $min: [
                          { $ifNull: ["$total", "$collectedAmount"] },
                          "$collectedAmount"
                        ]
                      },
                      "$completedRefundAmount"
                    ]
                  }
                ]
              }
            }
          }
        }
      ])
    ]);
    const refundByOrder = new Map<string, number>();
    for(const refund of refundRows) {
      const key = String(refund.orderId);
      refundByOrder.set(key, (refundByOrder.get(key) || 0) + (Number(refund.amount) || 0));
    }
    const paymentsByOrder = new Map<string, any[]>();
    for(const payment of paymentRows) {
      const key = String(payment.orderId);
      const list = paymentsByOrder.get(key) || [];
      list.push({ provider: payment.provider, amount: payment.amount, status: payment.status, paidAt: payment.paidAt || null, createdAt: payment.createdAt });
      paymentsByOrder.set(key, list);
    }
    summary.totalSpend = Number(spendRows[0]?.total) || 0;
    operationData.payments = relatedOrders.slice(0, 200).map(order => ({
      orderId: String(order._id),
      orderCode: order.code,
      total: order.total || 0,
      paidAmount: order.paidAmount || (order.paymentStatus === "paid" ? order.total : 0),
      refundedAmount: refundByOrder.get(String(order._id)) || 0,
      paymentStatus: order.paymentStatus || "unpaid",
      paymentMethod: order.paymentMethod || "",
      paidAt: order.paidAt || null,
      status: order.status,
      transactions: paymentsByOrder.get(String(order._id)) || []
    }));
    operationData.paymentHistoryTruncated = orderCount > 200;
  }

  if(!canOperate) {
    operationData = {
      profile: { phone, name: relatedOrders[0]?.fullName || "" },
      payments: operationData.payments || [],
      paymentHistoryTruncated: orderCount > 200
    };
  }
  reply(res, {
    ...operationData,
    summary,
    orderCount,
    orders: canOperate ? safeOrders : [],
    page: canOperate ? page : 1,
    pageSize,
    pageCount: canOperate ? Math.ceil(orderCount / pageSize) : 0,
    relatedRecordsTruncated: orderCount > relatedOrders.length
  });
});

module.exports.getNotices = defineHandler(async (req, res) => {
  const since = new Date(String(req.query.since || ""));
  if(!Number.isFinite(+since)) return fail(res, "Thời điểm không hợp lệ.");
  const from = new Date(Math.max(+since, Date.now() - 300000));
  const [orders, workflowNotifications] = await Promise.all([
    Order.find({
      deleted: false,
      $or: [{ createdAt: { $gt: from } }, { paidAt: { $gt: from } }]
    }).select("code createdAt paidAt").sort({ updatedAt: -1 }).limit(30),
    AdminNotification.find({
      recipientAccountId: String(req.account.id),
      kind: { $in: ["review_care", "complaint_escalated"] },
      createdAt: { $gt: from }
    }).select("kind reviewCareId reviewTarget complaintId complaintCode").sort({ createdAt: -1 }).limit(30).lean()
  ]);
  const notices = [];
  for(const order of orders) {
    if(order.createdAt > from) notices.push({ kind: "created", id: order.id, code: order.code });
    if(order.paidAt && order.paidAt > from) notices.push({ kind: "paid", id: order.id, code: order.code });
  }
  for(const item of workflowNotifications) {
    if(item.kind === "review_care" && item.reviewCareId) {
      notices.push({ kind: "review_care", id: item.reviewCareId, code: item.reviewTarget || "Đánh giá tour" });
    }
    if(item.kind === "complaint_escalated" && item.complaintId) {
      notices.push({ kind: "complaint_escalated", id: item.complaintId, code: item.complaintCode || "Khiếu nại" });
    }
  }
  reply(res, { notices });
});

module.exports.getAuditHistory = defineHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 25);
  const entityType = String(req.query.entityType || "").trim().slice(0, 80);
  const action = String(req.query.action || "").trim().slice(0, 120);
  const keyword = String(req.query.keyword || "").trim().slice(0, 120);
  if(!Number.isSafeInteger(page) || page < 1 || page > 100000 ||
    !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    return fail(res, "Trang nhật ký không hợp lệ.");
  }
  const filter: Record<string, unknown> = {};
  if(entityType) filter.entityType = entityType;
  if(action) filter.action = new RegExp("^" + escapeRegex(action), "i");
  if(keyword) {
    const escaped = escapeRegex(keyword);
    filter.$or = [
      { action: new RegExp(escaped, "i") },
      { entityType: new RegExp(escaped, "i") },
      { entityId: new RegExp(escaped, "i") },
      { actor: new RegExp(escaped, "i") }
    ];
  }
  const [rows, total] = await Promise.all([
    Audit.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Audit.countDocuments(filter)
  ]);
  const actorIds = [...new Set(rows.map(row => String(row.actor || "")))]
    .filter(id => mongoose.isValidObjectId(id));
  const actors = actorIds.length
    ? await AccountAdmin.find({ _id: { $in: actorIds } })
      .select("fullName")
      .lean()
    : [];
  const actorNames = new Map(actors.map(actor => [String(actor._id), actor.fullName]));
  reply(res, {
    audits: rows.map(row => ({
      id: String(row._id),
      action: row.action,
      actor: String(row.actor || ""),
      actorName: actorNames.get(String(row.actor || "")) || String(row.actor || "Hệ thống"),
      actorType: row.actorType || "system",
      entityType: row.entityType || String(row.action || "").split(".")[0] || "system",
      entityId: String(row.entityId || ""),
      before: row.before || null,
      after: row.after || null,
      changedFields: row.changedFields || [],
      createdAt: row.createdAt
    })),
    total,
    page,
    limit,
    pageCount: Math.max(1, Math.ceil(total / limit))
  });
});

module.exports.getNotificationHistory = defineHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 20);
  const status = String(req.query.status || "all");
  const kind = String(req.query.kind || "all");
  if(!Number.isSafeInteger(page) || page < 1 || page > 100000 ||
    !Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
    !["all", "unread", "read"].includes(status) ||
    !["all", "created", "paid", "review_care", "complaint_escalated"].includes(kind)) {
    return fail(res, "Bộ lọc lịch sử thông báo không hợp lệ.");
  }
  const filter: Record<string, unknown> = {
    recipientAccountId: String(req.account.id)
  };
  if(status === "unread") filter.readAt = null;
  if(status === "read") filter.readAt = { $ne: null };
  if(kind !== "all") filter.kind = kind;
  const [rows, total, unreadCount] = await Promise.all([
    AdminNotification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AdminNotification.countDocuments(filter),
    AdminNotification.countDocuments({ recipientAccountId: String(req.account.id), readAt: null })
  ]);
  reply(res, {
    notifications: rows.map(row => ({
      id: String(row._id),
      kind: row.kind,
      orderId: row.orderId,
      orderCode: row.orderCode,
      reviewCareId: row.reviewCareId || "",
      reviewTarget: row.reviewTarget || "",
      complaintId: row.complaintId || "",
      complaintCode: row.complaintCode || "",
      readAt: row.readAt || null,
      createdAt: row.createdAt
    })),
    total,
    unreadCount,
    page,
    limit,
    pageCount: Math.max(1, Math.ceil(total / limit))
  });
});

module.exports.patchNotificationRead = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID thông báo không hợp lệ.");
  const row = await AdminNotification.findOneAndUpdate({
    _id: req.params.id,
    recipientAccountId: String(req.account.id)
  }, { $set: { readAt: new Date() } }, { new: true });
  if(!row) return fail(res, "Không tìm thấy thông báo.", 404);
  reply(res, { id: String(row.id), readAt: row.readAt });
});

module.exports.patchAllNotificationsRead = defineHandler(async (req, res) => {
  const result = await AdminNotification.updateMany({
    recipientAccountId: String(req.account.id),
    readAt: null
  }, { $set: { readAt: new Date() } });
  reply(res, { updatedCount: result.modifiedCount || 0 });
});

module.exports.getList = defineHandler(async (req, res) => {
  const [customers, refunds, audits, jobs, orders, customerStageRows, dueFollowUps] = await Promise.all([
    Customer.find({}).sort({ followUpAt: 1 }).limit(200),
    Refund.find({}).sort({ createdAt: -1 }).limit(200),
    Audit.find({}).sort({ createdAt: -1 }).limit(200),
    Mail.find({}).select("subject status attempts nextAt").sort({ createdAt: -1 }).limit(100),
    Order.find({ deleted: false }).select("code fullName phone items total status paymentStatus createdBy createdAt paidAt source")
      .sort({ createdAt: -1 }).limit(500),
    Customer.aggregate([
      { $match: { isDemo: { $ne: true } } },
      { $group: { _id: { $ifNull: ["$pipelineStage", "lead"] }, count: { $sum: 1 } } }
    ]),
    Customer.countDocuments({
      isDemo: { $ne: true },
      followUpStatus: "pending",
      followUpAt: { $lte: new Date() }
    })
  ]);
  const tours = await require("../../models/tour.model").find({ deleted: false })
    .select("name stops").sort({ name: 1 });
  reply(res, {
    customers,
    refunds,
    audits,
    jobs,
    orders,
    tours,
    customerPipeline: {
      counts: Object.fromEntries(customerStageRows.map(item => [item._id, item.count])),
      dueFollowUps
    }
  });
});

module.exports.getFollowups = defineHandler(async (req, res) => {
  const status = String(req.query.status || "due");
  const keyword = String(req.query.keyword || "").trim().slice(0, 100);
  const page = Number(req.query.page || 1);
  const includeDemo = String(req.query.includeDemo || "0");
  const pageSize = 20;
  if(!["0", "1"].includes(includeDemo)) {
    return fail(res, "Tùy chọn dữ liệu mẫu không hợp lệ.");
  }
  if(!["due", "upcoming", "done", "all"].includes(status)) {
    return fail(res, "Trạng thái lịch gọi không hợp lệ.");
  }
  if(!Number.isSafeInteger(page) || page < 1 || page > 100000) {
    return fail(res, "Trang lịch gọi không hợp lệ.");
  }

  const now = new Date();
  const filter: Record<string, unknown> = {
    followUpAt: { $ne: null }
  };
  if(includeDemo !== "1") filter.isDemo = { $ne: true };
  if(status === "due") {
    filter.followUpStatus = "pending";
    filter.followUpAt = { $lte: now };
  } else if(status === "upcoming") {
    filter.followUpStatus = "pending";
    filter.followUpAt = { $gt: now };
  } else if(status === "done") {
    filter.followUpStatus = "done";
  } else {
    filter.followUpStatus = { $in: ["pending", "done"] };
  }

  if(keyword) {
    const expression = new RegExp(escapeRegex(keyword), "i");
    filter.$or = [
      { phone: expression },
      { name: expression }
    ];
  }
  const [items, total, due, upcoming, done] = await Promise.all([
    Customer.find(filter)
      .select("phone name followUpAt followUpStatus pipelineStage lastContactAt version isDemo")
      .sort({ followUpAt: 1, _id: 1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Customer.countDocuments(filter),
    Customer.countDocuments({
      isDemo: { $ne: true },
      followUpStatus: "pending",
      followUpAt: { $lte: now }
    }),
    Customer.countDocuments({
      isDemo: { $ne: true },
      followUpStatus: "pending",
      followUpAt: { $gt: now }
    }),
    Customer.countDocuments({
      isDemo: { $ne: true },
      followUpStatus: "done",
      followUpAt: { $ne: null }
    })
  ]);
  reply(res, {
    items: items.map(item => ({
      phone: item.phone,
      name: item.name || "",
      followUpAt: item.followUpAt || null,
      followUpStatus: item.followUpStatus || "none",
      pipelineStage: item.pipelineStage || "lead",
      lastContactAt: item.lastContactAt || null,
      overdue: item.followUpStatus === "pending" && !!item.followUpAt && item.followUpAt < now,
      isDemo: !!item.isDemo,
      version: Number(item.version || 0)
    })),
    counts: { due, upcoming, done },
    pagination: {
      page,
      pageSize,
      total,
      pageCount: Math.ceil(total / pageSize)
    }
  });
});

module.exports.patchFollowup = defineHandler(async (req, res) => {
  const phone = String(req.params.phone || "");
  if(!/^0[0-9]{9}$/.test(phone)) {
    return fail(res, "Số điện thoại không hợp lệ.");
  }
  const { error, value } = Joi.object({
    action: Joi.string().valid("complete", "reschedule").required(),
    followUpAt: Joi.when("action", {
      is: "reschedule",
      then: Joi.date().iso().required(),
      otherwise: Joi.forbidden()
    }),
    version: Joi.number().integer().min(0).required()
  }).validate(req.body);
  if(error) {
    return fail(res, "Thông tin cập nhật lịch gọi không hợp lệ.");
  }
  const now = new Date();
  if(value.action === "reschedule" && value.followUpAt <= now) {
    return fail(res, "Lịch gọi mới phải ở thời điểm trong tương lai.");
  }

  const outcome = await mongoose.connection.transaction(async session => {
    const current = await Customer.findOne({
      phone,
      isDemo: { $ne: true }
    }).session(session);
    if(!current) {
      return { error: "Không tìm thấy lịch gọi của khách.", status: 404 };
    }
    const currentVersion = Number(current.version || 0);
    if(currentVersion !== value.version) {
      return { error: "Lịch gọi vừa được cập nhật. Hãy tải lại danh sách.", status: 409 };
    }
    if(value.action === "complete" && current.followUpStatus !== "pending") {
      return { error: "Lịch gọi này không còn ở trạng thái chờ xử lý.", status: 409 };
    }

    const versionFilter = currentVersion === 0
      ? { $or: [{ version: 0 }, { version: { $exists: false } }] }
      : { version: currentVersion };
    const nextStatus = value.action === "complete" ? "done" : "pending";
    const nextFollowUpAt = value.action === "reschedule" ? value.followUpAt : current.followUpAt;
    const updated = await Customer.findOneAndUpdate({
      phone,
      isDemo: { $ne: true },
      ...versionFilter
    }, {
      $set: {
        followUpStatus: nextStatus,
        followUpAt: nextFollowUpAt,
        ...(value.action === "complete" ? { lastContactAt: now } : {})
      },
      $inc: { version: 1 }
    }, { new: true, session });
    if(!updated) {
      return { error: "Lịch gọi vừa được cập nhật. Hãy tải lại danh sách.", status: 409 };
    }
    await operations.auditChange({
      action: value.action === "complete"
        ? "customer.followup.completed"
        : "customer.followup.rescheduled",
      actor: req.account.id,
      entityType: "customer",
      entityId: phone,
      before: {
        followUpAt: current.followUpAt || null,
        followUpStatus: current.followUpStatus || "none",
        version: currentVersion
      },
      after: {
        followUpAt: updated.followUpAt || null,
        followUpStatus: updated.followUpStatus,
        version: updated.version
      },
      session
    });
    return { updated };
  });
  if("error" in outcome) {
    return fail(res, outcome.error, outcome.status);
  }
  const updated = outcome.updated;
  reply(res, {
    customer: {
      phone: updated.phone,
      name: updated.name || "",
      followUpAt: updated.followUpAt || null,
      followUpStatus: updated.followUpStatus || "none",
      lastContactAt: updated.lastContactAt || null,
      version: Number(updated.version || 0)
    }
  });
});

module.exports.putCustomer = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    phone: Joi.string().pattern(/^0[0-9]{9}$/).required(),
    name: Joi.string().trim().max(80).allow("").required(),
    preferences: Joi.string().max(2000).allow("").required(),
    notes: Joi.string().max(4000).allow("").required(),
    followUpAt: Joi.date().iso().allow(null).required(),
    followUpStatus: Joi.string().valid("none", "pending", "done").required(),
    pipelineStage: Joi.string().valid("lead", "contacted", "qualified", "proposal", "won", "lost"),
    source: Joi.string().valid("website", "phone", "referral", "social", "other"),
    estimatedValue: Joi.number().integer().min(0).max(1000000000000),
    version: Joi.number().integer().min(0)
  }).validate(req.body);
  if(error || (value.followUpStatus === "pending" && !value.followUpAt)) return fail(res, "Thông tin khách hoặc lịch gọi lại không hợp lệ.");
  const current = await Customer.findOne({ phone: value.phone });
  const currentVersion = Number(current?.version || 0);
  if((value.version !== undefined && value.version !== currentVersion) || (!current && value.version !== undefined && value.version !== 0)) {
    return fail(res, "Hồ sơ khách vừa được cập nhật. Vui lòng tải lại rồi thử lần nữa.", 409);
  }
  const pipelineStage = value.pipelineStage || current?.pipelineStage || "lead";
  const currentStage = current?.pipelineStage || "lead";
  const stageChanged = pipelineStage !== currentStage;
  const source = value.source || current?.source || "other";
  const estimatedValue = value.estimatedValue ?? current?.estimatedValue ?? 0;
  const update = {
    phone: value.phone,
    name: value.name,
    preferences: value.preferences,
    notes: value.notes,
    followUpAt: value.followUpAt,
    followUpStatus: value.followUpStatus,
    pipelineStage,
    source,
    estimatedValue,
    owner: req.account.id,
    ...(stageChanged && pipelineStage !== "lead" ? { lastContactAt: new Date() } : {})
  };
  const mongoose = require("mongoose");
  let updated;
  try {
    await mongoose.connection.transaction(async session => {
      if(current) {
        const versionFilter = currentVersion === 0
          ? { $or: [{ version: 0 }, { version: { $exists: false } }] }
          : { version: currentVersion };
        updated = await Customer.findOneAndUpdate({ phone: value.phone, ...versionFilter }, {
          $set: update,
          $inc: { version: 1 },
          ...(stageChanged ? { $push: { pipelineHistory: { stage: pipelineStage, actor: req.account.id, at: new Date() } } } : {})
        }, { new: true, session });
      } else {
        [updated] = await Customer.create([{
          ...update,
          version: 1,
          pipelineHistory: [{ stage: pipelineStage, actor: req.account.id, at: new Date() }]
        }], { session });
      }
      if(!updated) return;
      await operations.auditChange({
        action: "customer.pipeline.updated",
        actor: req.account.id,
        entityType: "customer",
        entityId: value.phone,
        before: current ? {
          pipelineStage: current.pipelineStage || "lead",
          source: current.source || "other",
          estimatedValue: current.estimatedValue || 0,
          followUpAt: current.followUpAt || null,
          followUpStatus: current.followUpStatus || "none",
          version: currentVersion
        } : null,
        after: {
          pipelineStage: updated.pipelineStage,
          source: updated.source,
          estimatedValue: updated.estimatedValue,
          followUpAt: updated.followUpAt || null,
          followUpStatus: updated.followUpStatus,
          version: updated.version
        },
        session
      });
    });
  } catch(error) {
    if((error as { code?: number }).code === 11000) return fail(res, "Hồ sơ vừa được tạo ở nơi khác. Vui lòng tải lại.", 409);
    throw error;
  }
  if(!updated) return fail(res, "Hồ sơ vừa được cập nhật ở nơi khác. Vui lòng tải lại.", 409);
  reply(res, {
    customer: {
      phone: updated.phone,
      name: updated.name || "",
      preferences: updated.preferences || "",
      notes: updated.notes || "",
      followUpAt: updated.followUpAt || null,
      followUpStatus: updated.followUpStatus || "none",
      pipelineStage: updated.pipelineStage,
      source: updated.source,
      estimatedValue: updated.estimatedValue || 0,
      lastContactAt: updated.lastContactAt || null,
      pipelineHistory: (updated.pipelineHistory || []).map(event => ({
        stage: event.stage,
        actor: String(event.actor || "system"),
        at: event.at || null
      })),
      version: updated.version || 0,
      isDemo: !!updated.isDemo
    }
  });
});

module.exports.getManifestById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const order = await Order.findOne({ _id: req.params.id, deleted: false });
  if(!order) return fail(res, "Không tìm thấy đơn.", 404);
  const manifest = await Passenger.findOne({ orderId: order.id });
  reply(res, { order, passengers: manifest?.passengers || [] });
});

module.exports.putManifestById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const order = await Order.findOne({ _id: req.params.id, deleted: false, status: { $ne: "cancel" } });
  if(!order) return fail(res, "Không tìm thấy đơn đang hoạt động.", 404);
  const { error, value } = Joi.array().max(3000).items(Joi.object({
    name: Joi.string().trim().min(2).max(80).required(),
    type: Joi.string().valid("adult", "children", "baby").required(),
    pickup: Joi.string().max(200).allow("").required()
  })).validate(req.body?.passengers);
  if(error) return fail(res, "Danh sách hành khách không hợp lệ.");
  const limits = { adult: 0, children: 0, baby: 0 };
  for(const item of order.items) {
    limits.adult += item.quantityAdult;
    limits.children += item.quantityChildren;
    limits.baby += item.quantityBaby;
  }
  for(const type of Object.keys(limits)) {
    if(value.filter(item => item.type === type).length > limits[type]) return fail(res, "Số hành khách vượt số đã đặt.");
  }
  await Passenger.updateOne({ orderId: order.id }, { $set: { passengers: value } }, { upsert: true });
  await operations.audit("manifest.updated", req.account.id, order.id);
  reply(res, {});
});

module.exports.postRefund = defineHandler(async (req, res) => {
  const { orderId, amount, reason } = req.body || {};
  if(!validId(orderId) || !Number.isSafeInteger(amount) || amount < 1 || typeof reason !== "string" ||
    !reason.trim() || reason.length > 1000) return fail(res, "Thông tin hoàn tiền không hợp lệ.");
  const order = await Order.findOne({ _id: orderId, status: "cancel", deleted: false });
  const captured = order ? refundPolicy.capturedAmount(order) : 0;
  if(!order || amount > captured) return fail(res, "Chỉ lập hoàn tiền cho đơn đã hủy; số tiền không được vượt khoản thực thu.");
  try {
    await Refund.create({ orderId, amount, reason: reason.trim(), updatedBy: req.account.id });
  } catch(error) {
    if(error.code === 11000) return fail(res, "Đơn đã có hồ sơ hoàn tiền.", 409);
    throw error;
  }
  await operations.audit("refund.requested", req.account.id, orderId);
  reply(res, {});
});

module.exports.patchRefundById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const { error, value } = Joi.object({
    status: Joi.string().valid("approved", "completed", "rejected").required(),
    reference: Joi.string().trim().max(100).allow("").default(""),
    note: Joi.string().trim().max(1000).allow("").default("")
  }).validate(req.body);
  if(error || (value.status === "completed" && !value.reference)) {
    return fail(res, "Khi ghi nhận đã hoàn cần có mã giao dịch hoặc chứng từ.");
  }
  const from = value.status === "completed" ? "approved" : "requested";
  const update = {
    status: value.status,
    note: value.note,
    updatedBy: req.account.id,
    ...(value.status === "approved" ? { approvedAt: new Date() } : {}),
    ...(value.status === "completed" ? { reference: value.reference, completedAt: new Date() } : {})
  };
  let refund;
  try {
    refund = await mongoose.connection.transaction(async session => {
      const updated = await Refund.findOneAndUpdate(
        { _id: req.params.id, status: from },
        { $set: update },
        { new: true, session }
      );
      if(!updated) return null;
      if(value.status === "completed") {
        const order = await Order.findById(updated.orderId)
          .select("customerId")
          .session(session)
          .lean();
        if(order?.customerId) {
          await require("../../helpers/loyalty.helper").syncTier(
            order.customerId,
            session,
            "refund_completed"
          );
        }
      }
      await operations.audit(
        "refund." + value.status,
        req.account.id,
        updated.orderId,
        value.reference || value.note || "",
        session
      );
      return updated;
    });
  } catch(error) {
    if(error.code === 11000) return fail(res, "Mã giao dịch hoàn tiền đã được ghi nhận.", 409);
    throw error;
  }
  if(!refund) return fail(res, "Trạng thái hoàn tiền không cho phép.", 409);
  reply(res, {});
});

module.exports.putTourStopsById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const { error, value } = Joi.array().max(30).items(Joi.object({
    name: Joi.string().trim().min(2).max(100).required(),
    lat: Joi.number().min(-90).max(90).required(),
    lng: Joi.number().min(-180).max(180).required()
  })).validate(req.body?.stops);
  if(error) return fail(res, "Tọa độ điểm tham quan không hợp lệ.");
  const tour = await require("../../models/tour.model").findOneAndUpdate(
    { _id: req.params.id, deleted: false }, { $set: { stops: value } }, { new: true }
  );
  if(!tour) return fail(res, "Không tìm thấy tour.", 404);
  await operations.audit("tour.stops.updated", req.account.id, tour.id);
  reply(res, {});
});

module.exports.getMetrics = defineHandler(async (req, res) => {
  const paid = { deleted: false, paymentStatus: "paid", status: { $ne: "cancel" } };
  const [tours, staff, monthly, chat] = await Promise.all([
    Order.aggregate([{ $match: paid }, { $unwind: "$items" }, {
      $group: { _id: "$items.tourId", name: { $first: "$items.name" }, seats: {
        $sum: { $add: ["$items.quantityAdult", "$items.quantityChildren", "$items.quantityBaby"] }
      } }
    }, { $sort: { seats: -1 } }, { $limit: 20 }]),
    Order.aggregate([{ $match: { deleted: false, source: "phone" } }, {
      $group: { _id: "$createdBy", orders: { $sum: 1 }, revenue: {
        $sum: { $cond: [{ $and: [{ $eq: ["$paymentStatus", "paid"] }, { $ne: ["$status", "cancel"] }] }, "$total", 0] }
      } }
    }, { $sort: { revenue: -1 } }]),
    Order.aggregate([{ $match: paid }, { $group: {
      _id: { $dateToString: { format: "%Y-%m", date: { $ifNull: ["$paidAt", "$createdAt"] }, timezone: "Asia/Ho_Chi_Minh" } },
      revenue: { $sum: "$total" }, orders: { $sum: 1 }
    } }, { $sort: { _id: -1 } }, { $limit: 24 }]),
    require("../../models/chat-message.model").aggregate([{ $group: {
      _id: "$conversation",
      firstVisitor: { $min: { $cond: [{ $eq: ["$sender", "visitor"] }, "$createdAt", null] } },
      firstStaff: { $min: { $cond: [{ $eq: ["$sender", "staff"] }, "$createdAt", null] } }
    } }])
  ]);
  const times = chat.filter(item => item.firstVisitor && item.firstStaff && item.firstStaff >= item.firstVisitor)
    .map(item => (+item.firstStaff - +item.firstVisitor) / 1000);
  reply(res, { tours, staff, monthly, chat: { answered: times.length, averageSeconds: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null } });
});

