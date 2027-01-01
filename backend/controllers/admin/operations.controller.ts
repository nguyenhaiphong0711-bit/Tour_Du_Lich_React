export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");

const mongoose = require("mongoose");
const Joi = require("joi");
const Order = require("../../models/order.model");
const Tour = require("../../models/tour.model");
const City = require("../../models/city.model");
const Departure = require("../../models/departure.model");
const AdminNotification = require("../../models/admin-notification.model");
const { Customer, Audit, Refund, Mail, Passenger } = require("../../models/operations.model");
const Partner = require("../../models/partner.model");
const PartnerAssignment = require("../../models/partner-assignment.model");
const RoomingList = require("../../models/rooming-list.model");
const SalesQuote = require("../../models/sales-quote.model");
const AccountAdmin = require("../../models/account-admin.model");
const operations = require("../../helpers/operations.helper");
const { escapeRegex } = require("../../helpers/data.helper");
const refundPolicy = require("../../helpers/refund-policy.helper");
const { contextDto } = require("../../src/helpers/dto");

const validId = id => mongoose.isValidObjectId(id);
const reply = (res, data) => res.json({ code: "success", data: { ...contextDto(res.locals), ...data } });

const manifestAssignmentKey = (tourId, departureId) => JSON.stringify([
  String(tourId || ""),
  String(departureId || "")
]);

const manifestAssignmentsForOrder = order => {
  const assignments = new Map();
  for(const item of order.items || []) {
    const tourId = String(item.tourId || "");
    const departureId = String(item.departureId || "");
    const key = manifestAssignmentKey(tourId, departureId);
    const assignment = assignments.get(key) || {
      key,
      tourId,
      departureId,
      tourName: item.name || "",
      departureDate: item.departureDate || null,
      adult: 0,
      children: 0,
      baby: 0
    };
    assignment.adult += Number(item.quantityAdult || 0);
    assignment.children += Number(item.quantityChildren || 0);
    assignment.baby += Number(item.quantityBaby || 0);
    if(!assignment.tourName && item.name) assignment.tourName = item.name;
    if(!assignment.departureDate && item.departureDate) assignment.departureDate = item.departureDate;
    assignments.set(key, assignment);
  }
  if(!assignments.size) {
    assignments.set(manifestAssignmentKey("", ""), {
      key: manifestAssignmentKey("", ""),
      tourId: "",
      departureId: "",
      tourName: "",
      departureDate: null,
      adult: 0,
      children: 0,
      baby: 0
    });
  }
  return [...assignments.values()];
};

const passengerSignature = person => JSON.stringify([
  String(person.name || "").trim().toLocaleLowerCase("vi-VN"),
  String(person.type || ""),
  String(person.pickup || "").trim().toLocaleLowerCase("vi-VN"),
  String(person.tourId || ""),
  String(person.departureId || "")
]);

const roomingGuestKey = (orderId, personId) => `${String(orderId)}:${String(personId)}`;

const roomingAssignmentOptions = async departureId => {
  const assignments = await PartnerAssignment.find({
    departureId,
    partnerId: { $ne: "" },
    status: { $nin: ["declined", "cancelled"] },
    deleted: false
  }).select("partnerId service serviceDate status").sort({ serviceDate: 1 }).lean();
  const partnerIds = [...new Set(assignments.map(row => row.partnerId).filter(Boolean))];
  const partners = await Partner.find({
    _id: { $in: partnerIds },
    type: { $in: ["hotel", "supplier"] },
    status: "active",
    deleted: false
  }).select("name").lean();
  const partnerById = new Map<string, any>();
  for(const partner of partners) partnerById.set(String(partner._id), partner);
  return assignments.flatMap(assignment => {
    const partner = partnerById.get(String(assignment.partnerId));
    return partner ? [{
      id: String(assignment._id),
      partnerId: String(assignment.partnerId),
      hotelName: partner.name,
      service: assignment.service,
      serviceDate: assignment.serviceDate,
      status: assignment.status
    }] : [];
  });
};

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
    source: Joi.string().valid("website", "form", "chat", "phone", "referral", "social", "direct", "other"),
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

const pipelineStages = ["lead", "contacted", "qualified", "proposal", "won", "lost"];
const pipelineSources = ["website", "form", "chat", "phone", "referral", "social", "direct", "other"];

const salesPipelineOwner = async ownerId => {
  if(!validId(ownerId)) return null;
  const owner = await AccountAdmin.findOne({ _id: ownerId, status: "active" }).select("fullName role").lean();
  if(!owner) return null;
  const Role = require("../../models/role.model");
  const role = await Role.findOne({
    _id: owner.role,
    permissions: { $in: ["operations-manage", "setting-manage"] }
  }).select("_id").lean();
  return role ? owner : null;
};

const salesQuoteDto = quote => ({
  id: String(quote._id || quote.id),
  tourId: quote.tourId,
  tourName: quote.tourName,
  departureId: quote.departureId || "",
  departureDate: quote.departureDate,
  guests: quote.guests,
  unitPrice: quote.unitPrice,
  total: quote.total,
  note: quote.note || "",
  status: quote.status,
  validUntil: quote.validUntil,
  resultOrderId: quote.resultOrderId || "",
  version: Number(quote.version || 0),
  createdAt: quote.createdAt
});

module.exports.getSalesPipeline = defineHandler(async (req, res) => {
  const stage = String(req.query.stage || "all");
  const source = String(req.query.source || "all");
  const owner = String(req.query.owner || "all");
  const keyword = String(req.query.keyword || "").trim().slice(0, 100);
  const page = Number(req.query.page || 1);
  const pageSize = 100;
  if((stage !== "all" && !pipelineStages.includes(stage)) ||
    (source !== "all" && !pipelineSources.includes(source)) ||
    !Number.isSafeInteger(page) || page < 1 || page > 100000 ||
    (owner !== "all" && owner !== "unassigned" && !validId(owner))) {
    return fail(res, "Bộ lọc pipeline bán hàng không hợp lệ.");
  }

  const baseFilter: Record<string, unknown> = { isDemo: { $ne: true } };
  if(source !== "all") baseFilter.source = source;
  if(owner === "unassigned") baseFilter.owner = { $in: ["", null] };
  else if(owner !== "all") baseFilter.owner = owner;
  if(keyword) {
    const expression = new RegExp(escapeRegex(keyword), "i");
    baseFilter.$or = [
      { name: expression },
      { phone: expression },
      { destinations: expression }
    ];
  }
  const filter = stage === "all" ? baseFilter : { ...baseFilter, pipelineStage: stage };
  const [items, total, stageRows, roleRows] = await Promise.all([
    Customer.find(filter)
      .select("phone name notes destinations partySize lostReason convertedOrderId followUpAt followUpStatus pipelineStage source estimatedValue lastContactAt pipelineHistory version owner updatedAt")
      .sort({ updatedAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Customer.countDocuments(filter),
    Customer.aggregate([
      { $match: baseFilter },
      { $group: {
        _id: { $ifNull: ["$pipelineStage", "lead"] },
        count: { $sum: 1 },
        estimatedValue: { $sum: { $ifNull: ["$estimatedValue", 0] } }
      } }
    ]),
    require("../../models/role.model").find({
      permissions: { $in: ["operations-manage", "setting-manage"] }
    }).select("_id").lean()
  ]);
  const ownerIds = roleRows.map(item => String(item._id));
  const owners = ownerIds.length
    ? await AccountAdmin.find({ status: "active", role: { $in: ownerIds } }).select("_id fullName").sort({ fullName: 1 }).lean()
    : [];
  const ownerNames = new Map(owners.map(item => [String(item._id), item.fullName || ""]));
  const leadIds = items.map(item => String(item._id));
  const quoteRows = leadIds.length
    ? await SalesQuote.find({ leadId: { $in: leadIds } }).sort({ createdAt: -1, _id: -1 }).limit(500).lean()
    : [];
  const latestQuoteByLead = new Map();
  for(const quote of quoteRows) {
    const id = String(quote.leadId);
    if(!latestQuoteByLead.has(id)) latestQuoteByLead.set(id, quote);
  }
  const counts = Object.fromEntries(pipelineStages.map(key => [key, 0]));
  let estimatedValue = 0;
  for(const row of stageRows) {
    if(Object.hasOwn(counts, row._id)) counts[row._id] = row.count;
    estimatedValue += Number(row.estimatedValue) || 0;
  }
  const won = Number(counts.won) || 0;
  const lost = Number(counts.lost) || 0;
  const resolved = won + lost;
  reply(res, {
    items: items.map(item => ({
      id: String(item._id),
      phone: item.phone,
      name: item.name || "",
      notes: item.notes || "",
      destinations: item.destinations || "",
      partySize: Number(item.partySize) || 1,
      lostReason: item.lostReason || "",
      convertedOrderId: item.convertedOrderId || "",
      followUpAt: item.followUpAt || null,
      followUpStatus: item.followUpStatus || "none",
      pipelineStage: item.pipelineStage || "lead",
      source: item.source || "other",
      estimatedValue: Number(item.estimatedValue) || 0,
      lastContactAt: item.lastContactAt || null,
      pipelineHistory: (item.pipelineHistory || []).slice(-10).reverse().map(event => ({
        stage: event.stage,
        actor: String(event.actor || "system"),
        at: event.at || null
      })),
      owner: String(item.owner || ""),
      ownerName: ownerNames.get(String(item.owner || "")) || "Chưa phân công",
      latestQuote: latestQuoteByLead.has(String(item._id))
        ? salesQuoteDto(latestQuoteByLead.get(String(item._id)))
        : null,
      version: Number(item.version || 0),
      updatedAt: item.updatedAt || null
    })),
    owners: owners.map(item => ({ id: String(item._id), name: item.fullName || "Nhân viên" })),
    summary: {
      counts,
      total: Object.values(counts).reduce((sum, count) => sum + Number(count || 0), 0),
      estimatedValue,
      won,
      lost,
      conversionRate: resolved ? Number(((won / resolved) * 100).toFixed(1)) : 0
    },
    pagination: {
      page,
      pageSize,
      total,
      pageCount: Math.ceil(total / pageSize)
    }
  });
});

module.exports.getSalesQuoteOptions = defineHandler(async (_req, res) => {
  const visibleIds = await require("../../helpers/category.helper").visibleIds();
  const [tours, departures, cities] = await Promise.all([
    Tour.find({ category: { $in: visibleIds }, deleted: false, status: "active" })
      .select("name managedDepartures departureDate priceNewAdult stockAdult locations")
      .sort({ name: 1, _id: 1 }).limit(300).lean(),
    Departure.find({ status: "active", departureDate: { $gte: new Date() } })
      .select("tourId departureDate priceNewAdult stockAdult")
      .sort({ departureDate: 1, _id: 1 }).limit(1000).lean(),
    City.find({}).select("name").sort({ name: 1 }).limit(300).lean()
  ]);
  const cityMap = new Map(cities.map(city => [String(city._id), city.name || ""]));
  reply(res, {
    tours: tours.map(tour => ({
      id: String(tour._id), name: tour.name,
      managedDepartures: !!tour.managedDepartures,
      departureDate: tour.departureDate || null,
      priceAdult: Number(tour.priceNewAdult) || 0,
      stockAdult: Number(tour.stockAdult) || 0,
      locations: (tour.locations || []).map(id => ({ id: String(id), name: cityMap.get(String(id)) || "Điểm khởi hành" })),
      departures: departures.filter(item => String(item.tourId) === String(tour._id)).map(item => ({
        id: String(item._id), date: item.departureDate,
        priceAdult: Number(item.priceNewAdult) || 0,
        stockAdult: Number(item.stockAdult) || 0
      }))
    }))
  });
});

module.exports.postSalesLead = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    phone: Joi.string().pattern(/^0[0-9]{9}$/).required(),
    name: Joi.string().trim().min(2).max(80).required(),
    source: Joi.string().valid(...pipelineSources).required(),
    destinations: Joi.string().trim().max(200).allow("").default(""),
    partySize: Joi.number().integer().min(1).max(100).default(1),
    notes: Joi.string().trim().max(4000).allow("").default(""),
    estimatedValue: Joi.number().integer().min(0).max(1000000000000).default(0),
    followUpAt: Joi.date().iso().allow(null),
    ownerId: Joi.string().allow("").default("")
  }).validate(req.body);
  if(error) return fail(res, "Thông tin khách tiềm năng không hợp lệ.");
  const owner = value.ownerId ? await salesPipelineOwner(value.ownerId) : null;
  if(value.ownerId && !owner) return fail(res, "Nhân viên phụ trách không hợp lệ hoặc không có quyền vận hành.");
  if(value.followUpAt && new Date(value.followUpAt) <= new Date()) {
    return fail(res, "Lịch gọi lại phải ở thời điểm trong tương lai.");
  }
  const session = await mongoose.startSession();
  let lead;
  try {
    await session.withTransaction(async () => {
      const existing = await Customer.findOne({ phone: value.phone }).session(session);
      if(existing) return;
      [lead] = await Customer.create([{
        phone: value.phone,
        name: value.name,
        source: value.source,
        destinations: value.destinations,
        partySize: value.partySize,
        notes: value.notes,
        estimatedValue: value.estimatedValue,
        followUpAt: value.followUpAt || undefined,
        followUpStatus: value.followUpAt ? "pending" : "none",
        pipelineStage: "lead",
        owner: value.ownerId,
        pipelineHistory: [{ stage: "lead", actor: String(req.account.id), at: new Date() }],
        version: 1
      }], { session });
      await operations.auditChange({
        action: "sales.lead.created",
        actor: req.account.id,
        entityType: "sales-lead",
        entityId: lead.id,
        before: null,
        after: {
          stage: "lead",
          source: lead.source,
          partySize: lead.partySize,
          estimatedValue: lead.estimatedValue,
          owner: lead.owner,
          version: lead.version
        },
        session
      });
    });
  } catch(error) {
    if((error as { code?: number }).code === 11000) return fail(res, "Số điện thoại đã có trong CRM. Tải lại pipeline để mở hồ sơ hiện có.", 409);
    throw error;
  } finally {
    await session.endSession();
  }
  if(!lead) return fail(res, "Số điện thoại đã có trong CRM. Tải lại pipeline để mở hồ sơ hiện có.", 409);
  reply(res, { lead: {
    id: String(lead.id), phone: lead.phone, name: lead.name, source: lead.source,
    destinations: lead.destinations, partySize: lead.partySize, notes: lead.notes,
    estimatedValue: lead.estimatedValue, followUpAt: lead.followUpAt || null,
    followUpStatus: lead.followUpStatus, pipelineStage: lead.pipelineStage,
    owner: lead.owner || "", version: lead.version
  } });
});

module.exports.putSalesLead = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "Hồ sơ khách tiềm năng không hợp lệ.");
  const { error, value } = Joi.object({
    name: Joi.string().trim().min(2).max(80).required(),
    source: Joi.string().valid(...pipelineSources).required(),
    destinations: Joi.string().trim().max(200).allow("").required(),
    partySize: Joi.number().integer().min(1).max(100).required(),
    notes: Joi.string().trim().max(4000).allow("").required(),
    estimatedValue: Joi.number().integer().min(0).max(1000000000000).required(),
    pipelineStage: Joi.string().valid(...pipelineStages).required(),
    lostReason: Joi.string().trim().max(1000).allow("").default(""),
    followUpAt: Joi.date().iso().allow(null).required(),
    ownerId: Joi.string().allow("").required(),
    version: Joi.number().integer().min(0).required()
  }).validate(req.body);
  if(error || (value.pipelineStage === "lost" && !value.lostReason.trim())) {
    return fail(res, "Hồ sơ mất khách cần có lý do; các trường còn lại phải hợp lệ.");
  }
  if(value.pipelineStage === "won") return fail(res, "Chỉ chuyển sang Đặt tour sau khi chuyển báo giá thành đơn.", 409);
  if(value.followUpAt && new Date(value.followUpAt) <= new Date()) {
    return fail(res, "Lịch gọi lại phải ở thời điểm trong tương lai.");
  }
  const owner = value.ownerId ? await salesPipelineOwner(value.ownerId) : null;
  if(value.ownerId && !owner) return fail(res, "Nhân viên phụ trách không hợp lệ hoặc không có quyền vận hành.");
  const current = await Customer.findOne({ _id: req.params.id, isDemo: { $ne: true } });
  if(!current) return fail(res, "Không tìm thấy khách tiềm năng.", 404);
  if(Number(current.version || 0) !== value.version) return fail(res, "Hồ sơ vừa được cập nhật ở nơi khác. Vui lòng tải lại.", 409);
  if(current.pipelineStage === "won") return fail(res, "Đơn đã được tạo; không thể sửa lại giai đoạn bán hàng.", 409);
  const stageChanged = (current.pipelineStage || "lead") !== value.pipelineStage;
  const versionFilter = value.version === 0
    ? { $or: [{ version: 0 }, { version: { $exists: false } }] }
    : { version: value.version };
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await Customer.findOneAndUpdate({ _id: current.id, ...versionFilter }, {
        $set: {
          name: value.name,
          source: value.source,
          destinations: value.destinations,
          partySize: value.partySize,
          notes: value.notes,
          estimatedValue: value.estimatedValue,
          pipelineStage: value.pipelineStage,
          lostReason: value.pipelineStage === "lost" ? value.lostReason.trim() : "",
          followUpAt: value.followUpAt || null,
          followUpStatus: value.followUpAt ? "pending" : "none",
          owner: value.ownerId,
          ...(stageChanged && value.pipelineStage !== "lead" ? { lastContactAt: new Date() } : {})
        },
        $inc: { version: 1 },
        ...(stageChanged ? { $push: { pipelineHistory: { stage: value.pipelineStage, actor: String(req.account.id), at: new Date() } } } : {})
      }, { new: true, session });
      if(!updated) return;
      await operations.auditChange({
        action: "sales.lead.updated",
        actor: req.account.id,
        entityType: "sales-lead",
        entityId: updated.id,
        before: {
          stage: current.pipelineStage || "lead",
          source: current.source,
          estimatedValue: current.estimatedValue,
          partySize: current.partySize,
          owner: current.owner,
          version: value.version
        },
        after: {
          stage: updated.pipelineStage,
          source: updated.source,
          estimatedValue: updated.estimatedValue,
          partySize: updated.partySize,
          owner: updated.owner,
          version: updated.version
        },
        session
      });
    });
  } finally {
    await session.endSession();
  }
  if(!updated) return fail(res, "Hồ sơ vừa được cập nhật ở nơi khác. Vui lòng tải lại.", 409);
  reply(res, { lead: {
    id: String(updated.id), phone: updated.phone, name: updated.name,
    source: updated.source, destinations: updated.destinations,
    partySize: updated.partySize, notes: updated.notes,
    estimatedValue: updated.estimatedValue, pipelineStage: updated.pipelineStage,
    lostReason: updated.lostReason || "", followUpAt: updated.followUpAt || null,
    followUpStatus: updated.followUpStatus, owner: updated.owner || "",
    version: updated.version
  } });
});

module.exports.postSalesQuote = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "Hồ sơ khách tiềm năng không hợp lệ.");
  const { error, value } = Joi.object({
    tourId: Joi.string().hex().length(24).required(),
    departureId: Joi.string().hex().length(24).allow("").default(""),
    locationFrom: Joi.string().hex().length(24).required(),
    guests: Joi.number().integer().min(1).max(100).required(),
    note: Joi.string().trim().max(1000).allow("").default(""),
    validUntil: Joi.date().iso()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin báo giá không hợp lệ.");
  const lead = await Customer.findOne({ _id: req.params.id, isDemo: { $ne: true }, pipelineStage: { $nin: ["won", "lost"] } });
  if(!lead) return fail(res, "Không tìm thấy khách tiềm năng đang mở.", 404);
  const visibleIds = await require("../../helpers/category.helper").visibleIds();
  const item = {
    tourId: value.tourId,
    departureId: value.departureId,
    locationFrom: value.locationFrom,
    quantityAdult: value.guests,
    quantityChildren: 0,
    quantityBaby: 0
  };
  const available = await require("../../helpers/departure.helper").available(item, {
    category: { $in: visibleIds }, deleted: false, status: "active"
  });
  if(!available || available.stockAdult < value.guests) return fail(res, "Tour hoặc lịch khởi hành không còn đủ chỗ để báo giá.", 409);
  const city = await City.findById(value.locationFrom).select("name").lean();
  if(!city) return fail(res, "Điểm khởi hành không tồn tại.");
  const validUntil = value.validUntil ? new Date(value.validUntil) : new Date(Date.now() + 7 * 86400000);
  if(validUntil <= new Date() || validUntil > new Date(Date.now() + 30 * 86400000)) {
    return fail(res, "Báo giá phải còn hiệu lực từ hiện tại đến tối đa 30 ngày.");
  }
  const unitPrice = Number(available.priceNewAdult);
  const total = unitPrice * value.guests;
  if(!Number.isSafeInteger(unitPrice) || unitPrice < 1 || !Number.isSafeInteger(total)) return fail(res, "Giá tour chưa hợp lệ.");
  const session = await mongoose.startSession();
  let quote;
  try {
    await session.withTransaction(async () => {
      [quote] = await SalesQuote.create([{
        leadId: String(lead.id), phone: lead.phone, customerName: lead.name,
        tourId: String(value.tourId), tourName: available.name,
        departureId: value.departureId,
        departureDate: available.departureDate,
        locationFrom: String(value.locationFrom), guests: value.guests,
        unitPrice, total, note: value.note, validUntil,
        status: "draft", createdBy: String(req.account.id), updatedBy: String(req.account.id), version: 1
      }], { session });
      await operations.auditChange({
        action: "sales.quote.created",
        actor: req.account.id,
        entityType: "sales-quote",
        entityId: quote.id,
        before: null,
        after: { leadId: lead.id, tourId: quote.tourId, guests: quote.guests, total: quote.total, status: quote.status, version: quote.version },
        session
      });
    });
  } finally {
    await session.endSession();
  }
  reply(res, { quote: salesQuoteDto(quote) });
});

module.exports.patchSalesQuote = defineHandler(async (req, res) => {
  if(!validId(req.params.id) || !validId(req.params.quoteId)) return fail(res, "Hồ sơ hoặc báo giá không hợp lệ.");
  const { error, value } = Joi.object({
    status: Joi.string().valid("sent", "accepted", "rejected").required(),
    version: Joi.number().integer().min(0).required()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin cập nhật báo giá không hợp lệ.");
  const quote = await SalesQuote.findOne({ _id: req.params.quoteId, leadId: req.params.id });
  if(!quote) return fail(res, "Không tìm thấy báo giá.", 404);
  const allowed = { draft: ["sent"], sent: ["accepted", "rejected"] };
  if(quote.version !== value.version) return fail(res, "Báo giá vừa được cập nhật ở nơi khác. Vui lòng tải lại.", 409);
  if(!allowed[quote.status]?.includes(value.status)) return fail(res, "Trạng thái hiện tại không cho phép thao tác này.", 409);
  if(value.status === "accepted" && quote.validUntil <= new Date()) {
    quote.status = "expired";
    quote.version += 1;
    quote.updatedBy = String(req.account.id);
    await quote.save();
    return fail(res, "Báo giá đã hết hạn.", 409);
  }
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await SalesQuote.findOneAndUpdate({ _id: quote.id, version: value.version }, {
        $set: { status: value.status, updatedBy: String(req.account.id) },
        $inc: { version: 1 }
      }, { new: true, session });
      if(!updated) return;
      if(value.status === "sent") {
        const lead = await Customer.findOne({ _id: req.params.id, pipelineStage: { $nin: ["won", "lost"] } }).session(session);
        if(!lead) throw new Error("Không tìm thấy khách tiềm năng đang mở.");
        const stageChanged = lead.pipelineStage !== "proposal";
        if(stageChanged) {
          const leadVersionFilter = Number(lead.version || 0) === 0
            ? { $or: [{ version: 0 }, { version: { $exists: false } }] }
            : { version: lead.version };
          const leadUpdate = await Customer.updateOne({ _id: lead.id, ...leadVersionFilter }, {
            $set: { pipelineStage: "proposal", lastContactAt: new Date() },
            $inc: { version: 1 },
            $push: { pipelineHistory: { stage: "proposal", actor: String(req.account.id), at: new Date() } }
          }, { session });
          if(!leadUpdate.modifiedCount) throw new Error("Hồ sơ khách vừa được cập nhật ở nơi khác.");
        }
      }
      await operations.auditChange({
        action: "sales.quote." + value.status,
        actor: req.account.id,
        entityType: "sales-quote",
        entityId: updated.id,
        before: { status: quote.status, version: value.version },
        after: { status: updated.status, version: updated.version },
        session
      });
    });
  } finally {
    await session.endSession();
  }
  if(!updated) return fail(res, "Báo giá vừa được cập nhật ở nơi khác. Vui lòng tải lại.", 409);
  reply(res, { quote: salesQuoteDto(updated) });
});

module.exports.postConvertSalesQuote = defineHandler(async (req, res) => {
  if(!validId(req.params.id) || !validId(req.params.quoteId)) return fail(res, "Hồ sơ hoặc báo giá không hợp lệ.");
  const { error, value } = Joi.object({
    paymentMethod: Joi.string().valid("money").required(),
    note: Joi.string().max(2000).allow("").default("")
  }).validate(req.body);
  if(error) return fail(res, "Thông tin chuyển báo giá thành đơn không hợp lệ.");
  const quote = await SalesQuote.findOne({ _id: req.params.quoteId, leadId: req.params.id });
  if(!quote) return fail(res, "Không tìm thấy báo giá.", 404);
  const requestKey = "sales-quote:" + String(quote.id);
  const existing = await Order.findOne({ bookingRequestKey: requestKey }).select("_id code total status");
  if(existing) {
    await SalesQuote.updateOne({ _id: quote.id }, { $set: { status: "converted", resultOrderId: String(existing.id) } });
    const currentLead = await Customer.findById(req.params.id).select("pipelineStage convertedOrderId conversionQuoteId");
    if(currentLead?.pipelineStage !== "won") {
      await Customer.updateOne({ _id: req.params.id, conversionQuoteId: String(quote.id) }, {
        $set: { pipelineStage: "won", convertedOrderId: String(existing.id), followUpAt: null, followUpStatus: "done" },
        $unset: { conversionQuoteId: "", conversionLockAt: "" },
        $inc: { version: 1 },
        $push: { pipelineHistory: { stage: "won", actor: String(req.account.id), at: new Date() } }
      });
    }
    return reply(res, { order: { id: String(existing.id), code: existing.code, total: existing.total, status: existing.status }, idempotent: true });
  }
  if(!["accepted", "converting"].includes(quote.status)) return fail(res, "Chỉ chuyển được báo giá đã được khách chấp nhận thành đơn.", 409);
  if(quote.status !== "converting" && quote.validUntil <= new Date()) {
    await SalesQuote.updateOne({ _id: quote.id, version: quote.version }, { $set: { status: "expired" }, $inc: { version: 1 } });
    return fail(res, "Báo giá đã hết hạn.", 409);
  }
  const lead = await Customer.findOne({ _id: req.params.id, isDemo: { $ne: true } });
  if(!lead) return fail(res, "Không tìm thấy khách tiềm năng.", 404);
  if(lead.pipelineStage === "won" || lead.pipelineStage === "lost") return fail(res, "Khách tiềm năng đã kết thúc; không thể tạo thêm đơn từ báo giá.", 409);
  let conversionVersion = quote.version;
  if(quote.status === "accepted") {
    const locked = await SalesQuote.findOneAndUpdate({ _id: quote.id, status: "accepted", version: quote.version }, {
      $set: { status: "converting", updatedBy: String(req.account.id) },
      $inc: { version: 1 }
    }, { new: true });
    if(!locked) return fail(res, "Báo giá đang được chuyển thành đơn ở yêu cầu khác. Vui lòng tải lại.", 409);
    conversionVersion = locked.version;
  }
  const claimed = await Customer.findOneAndUpdate({
    _id: lead.id,
    pipelineStage: { $nin: ["won", "lost"] },
    $or: [
      { conversionQuoteId: "" },
      { conversionQuoteId: { $exists: false } },
      { conversionQuoteId: String(quote.id) }
    ]
  }, {
    $set: { conversionQuoteId: String(quote.id), conversionLockAt: new Date() }
  }, { new: true });
  if(!claimed) {
    if(quote.status === "accepted") await SalesQuote.updateOne({ _id: quote.id, status: "converting" }, { $set: { status: "accepted" }, $inc: { version: 1 } });
    return fail(res, "Một báo giá khác của khách đang được chuyển thành đơn.", 409);
  }
  let order;
  try {
    const booking = require("../../helpers/booking.helper");
    order = await booking.create({
      fullName: lead.name || quote.customerName,
      phone: lead.phone,
      note: value.note || quote.note,
      paymentMethod: value.paymentMethod,
      items: [{
        tourId: quote.tourId,
        ...(quote.departureId ? { departureId: quote.departureId } : {}),
        locationFrom: quote.locationFrom,
        quantityAdult: quote.guests,
        quantityChildren: 0,
        quantityBaby: 0
      }]
    }, {
      source: "phone",
      createdBy: req.account.id,
      bookingRequestKey: requestKey,
      expectedPriceAdult: quote.unitPrice
    });
  } catch(error) {
    await SalesQuote.updateOne({ _id: quote.id, status: "converting" }, {
      $set: { status: "accepted", updatedBy: String(req.account.id) },
      $inc: { version: 1 }
    });
    await Customer.updateOne({ _id: lead.id, conversionQuoteId: String(quote.id) }, {
      $unset: { conversionQuoteId: "", conversionLockAt: "" }
    });
    return fail(res, (error as Error).message || "Không thể tạo đơn từ báo giá.", 409);
  }
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await SalesQuote.findOneAndUpdate({ _id: quote.id, status: "converting", version: conversionVersion }, {
        $set: { status: "converted", resultOrderId: String(order.id), updatedBy: String(req.account.id) },
        $inc: { version: 1 }
      }, { new: true, session });
      if(!updated) return;
      const leadUpdate = await Customer.findOneAndUpdate({ _id: lead.id, conversionQuoteId: String(quote.id) }, {
        $set: { pipelineStage: "won", convertedOrderId: String(order.id), followUpAt: null, followUpStatus: "done" },
        $unset: { conversionQuoteId: "", conversionLockAt: "" },
        $inc: { version: 1 },
        $push: { pipelineHistory: { stage: "won", actor: String(req.account.id), at: new Date() } }
      }, { new: true, session });
      if(!leadUpdate) throw new Error("Khách tiềm năng vừa được chuyển thành đơn ở thao tác khác.");
      await operations.auditChange({
        action: "sales.quote.converted",
        actor: req.account.id,
        entityType: "sales-quote",
        entityId: updated.id,
        before: { status: quote.status, version: quote.version },
        after: { status: updated.status, orderId: order.id, version: updated.version },
        session
      });
    });
  } catch(error) {
    throw error;
  } finally {
    await session.endSession();
  }
  if(!updated) return fail(res, "Báo giá vừa được xử lý ở nơi khác. Vui lòng tải lại.", 409);
  reply(res, { order: { id: String(order.id), code: order.code, total: order.total, status: order.status }, quote: salesQuoteDto(updated) });
});

module.exports.getManifestById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const order = await Order.findOne({ _id: req.params.id, deleted: false });
  if(!order) return fail(res, "Không tìm thấy đơn.", 404);
  const manifest = await Passenger.findOne({ orderId: order.id });
  const assignments = manifestAssignmentsForOrder(order);
  const passengers = (manifest?.passengers || []).map(person => {
    const row = person.toObject ? person.toObject() : person;
    if(assignments.length === 1) {
      return {
        ...row,
        tourId: assignments[0].tourId,
        departureId: assignments[0].departureId
      };
    }
    return {
      ...row,
      tourId: row.tourId || "",
      departureId: row.departureId || ""
    };
  });
  reply(res, { order, passengers, assignments });
});

module.exports.putManifestById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const order = await Order.findOne({ _id: req.params.id, deleted: false, status: { $ne: "cancel" } });
  if(!order) return fail(res, "Không tìm thấy đơn đang hoạt động.", 404);
  const { error, value } = Joi.array().max(3000).items(Joi.object({
    personId: Joi.string().hex().length(24).allow("").default(""),
    name: Joi.string().trim().min(2).max(80).required(),
    type: Joi.string().valid("adult", "children", "baby").required(),
    pickup: Joi.string().max(200).allow("").required(),
    tourId: Joi.string().max(100).allow("").default(""),
    departureId: Joi.string().max(100).allow("").default("")
  })).validate(req.body?.passengers);
  if(error) return fail(res, "Danh sách hành khách không hợp lệ.");
  const currentManifest = await Passenger.findOne({ orderId: order.id }).lean();
  const existingPassengers = currentManifest?.passengers || [];
  const assignments = manifestAssignmentsForOrder(order);
  const assignmentByKey = new Map(assignments.map(item => [item.key, item]));
  const counts = new Map(assignments.map(item => [item.key, { adult: 0, children: 0, baby: 0 }]));
  const savedPassengers = [];
  const usedPersonIds = new Set();
  const unusedExisting = existingPassengers.slice();
  for(const person of value) {
    let tourId = person.tourId;
    let departureId = person.departureId;
    if(assignments.length === 1) {
      if((tourId || departureId) && !assignmentByKey.has(manifestAssignmentKey(tourId, departureId))) {
        return fail(res, "Lịch của hành khách không thuộc đơn hàng.");
      }
      tourId = assignments[0].tourId;
      departureId = assignments[0].departureId;
    }
    const key = manifestAssignmentKey(tourId, departureId);
    const assignment = assignmentByKey.get(key);
    if(!assignment) return fail(res, "Mỗi hành khách phải được gắn với một tour và lịch khởi hành trong đơn.");
    const assignedCounts = counts.get(key);
    assignedCounts[person.type] += 1;
    if(assignedCounts[person.type] > assignment[person.type]) {
      return fail(res, "Số hành khách tại một tour hoặc lịch khởi hành vượt số đã đặt.");
    }
    let personId = person.personId;
    if(personId) {
      const existing = unusedExisting.find(row => String(row.personId || "") === personId);
      if(!existing || usedPersonIds.has(personId)) return fail(res, "Mã hành khách không hợp lệ hoặc bị lặp.");
      unusedExisting.splice(unusedExisting.indexOf(existing), 1);
    } else {
      const signature = passengerSignature({ ...person, tourId: assignment.tourId, departureId: assignment.departureId });
      const existing = unusedExisting.find(row => passengerSignature(row) === signature && row.personId);
      if(existing) {
        personId = String(existing.personId);
        unusedExisting.splice(unusedExisting.indexOf(existing), 1);
      } else {
        personId = new mongoose.Types.ObjectId().toString();
      }
    }
    if(usedPersonIds.has(personId)) return fail(res, "Mã hành khách không hợp lệ hoặc bị lặp.");
    usedPersonIds.add(personId);
    savedPassengers.push({ ...person, personId, tourId: assignment.tourId, departureId: assignment.departureId });
  }
  const nextPersonIds = new Set(savedPassengers.map(person => person.personId));
  const removedPersonIds = existingPassengers
    .map(person => String(person.personId || ""))
    .filter(personId => personId && !nextPersonIds.has(personId));
  if(removedPersonIds.length) {
    const assignedGuest = await RoomingList.findOne({
      "rooms.guests": { $elemMatch: { orderId: String(order.id), personId: { $in: removedPersonIds } } }
    }).select("_id").lean();
    if(assignedGuest) return fail(res, "Hãy gỡ hành khách khỏi danh sách chia phòng trước khi xóa khỏi đoàn.", 409);
  }
  await Passenger.updateOne({ orderId: order.id }, { $set: { passengers: savedPassengers } }, { upsert: true });
  await operations.audit("manifest.updated", req.account.id, order.id);
  reply(res, { passengers: savedPassengers, assignments });
});

module.exports.getRoomingDepartures = defineHandler(async (req, res) => {
  const departures = await Order.aggregate([
    { $match: { deleted: false, status: { $ne: "cancel" } } },
    { $unwind: "$items" },
    { $match: { "items.departureId": { $exists: true, $nin: ["", null] } } },
    {
      $group: {
        _id: "$items.departureId",
        tourId: { $first: "$items.tourId" },
        tourName: { $first: "$items.name" },
        departureDate: { $first: "$items.departureDate" },
        orderIds: { $addToSet: "$_id" },
        travelerCount: {
          $sum: {
            $add: [
              { $ifNull: ["$items.quantityAdult", 0] },
              { $ifNull: ["$items.quantityChildren", 0] },
              { $ifNull: ["$items.quantityBaby", 0] }
            ]
          }
        }
      }
    },
    {
      $project: {
        _id: 0,
        departureId: "$_id",
        tourId: 1,
        tourName: 1,
        departureDate: 1,
        orderCount: { $size: "$orderIds" },
        travelerCount: 1
      }
    },
    { $sort: { departureDate: 1, tourName: 1 } }
  ]);
  reply(res, { departures });
});

module.exports.getRoomingByDepartureId = defineHandler(async (req, res) => {
  const departureId = String(req.params.departureId || "").trim();
  if(!departureId || departureId.length > 100) return fail(res, "Lịch khởi hành không hợp lệ.");
  const orders = await Order.find({
    deleted: false,
    status: { $ne: "cancel" },
    "items.departureId": departureId
  }).select("code fullName items").sort({ createdAt: 1 }).lean();
  const orderIds = orders.map(order => order._id);
  const manifests = orderIds.length
    ? await Passenger.find({ orderId: { $in: orderIds } }).select("orderId passengers updatedAt").lean()
    : [];
  const manifestByOrder = new Map<string, any>();
  for(const manifest of manifests) manifestByOrder.set(String(manifest.orderId), manifest);
  const roster = [];
  for(const order of orders) {
    const manifest = manifestByOrder.get(String(order._id));
    if(!manifest) continue;
    const assignments = manifestAssignmentsForOrder(order);
    const matchingAssignments = assignments.filter(item => item.departureId === departureId);
    if(!matchingAssignments.length) continue;
    const seen = new Set();
    let changed = false;
    const passengers = (manifest.passengers || []).map(person => {
      let personId = String(person.personId || "");
      if(!/^[a-f0-9]{24}$/i.test(personId) || seen.has(personId)) {
        personId = new mongoose.Types.ObjectId().toString();
        changed = true;
      }
      seen.add(personId);
      return { ...person, personId };
    });
    if(changed) {
      const update = await Passenger.updateOne(
        { _id: manifest._id, updatedAt: manifest.updatedAt },
        { $set: { passengers } }
      );
      if(update.modifiedCount !== 1) return fail(res, "Danh sách khách vừa được thay đổi. Vui lòng tải lại.", 409);
    }
    for(const person of passengers) {
      const belongsToDeparture = person.departureId === departureId ||
        (!person.departureId && matchingAssignments.length === 1 && assignments.length === 1);
      if(!belongsToDeparture) continue;
      const assignedOrderItem = order.items.find(item =>
        String(item.departureId || "") === departureId &&
        (!person.tourId || String(item.tourId || "") === String(person.tourId))
      );
      if(!assignedOrderItem) continue;
      roster.push({
        orderId: String(order._id),
        orderCode: order.code,
        bookerName: order.fullName,
        personId: person.personId,
        name: person.name || "",
        type: person.type || "adult",
        pickup: person.pickup || ""
      });
    }
  }
  const rooming = await RoomingList.findOne({ departureId }).lean();
  const roomByGuest = new Map();
  for(const room of rooming?.rooms || []) {
    for(const guest of room.guests || []) roomByGuest.set(roomingGuestKey(guest.orderId, guest.personId), room.code);
  }
  const guests = roster.map(person => ({
    ...person,
    roomCode: roomByGuest.get(roomingGuestKey(person.orderId, person.personId)) || ""
  }));
  const hotels = await roomingAssignmentOptions(departureId);
  reply(res, {
    departureId,
    version: rooming?.version || 0,
    hotelAssignmentId: rooming?.hotelAssignmentId || "",
    rooms: rooming?.rooms || [],
    guests,
    hotels
  });
});

module.exports.putRoomingByDepartureId = defineHandler(async (req, res) => {
  const departureId = String(req.params.departureId || "").trim();
  if(!departureId || departureId.length > 100) return fail(res, "Lịch khởi hành không hợp lệ.");
  const { error, value } = Joi.object({
    version: Joi.number().integer().min(0).required(),
    hotelAssignmentId: Joi.string().max(100).allow("").default(""),
    rooms: Joi.array().max(200).items(Joi.object({
      code: Joi.string().trim().min(1).max(24).required(),
      roomType: Joi.string().valid("single", "double", "twin", "triple", "family").required(),
      capacity: Joi.number().integer().min(1).max(8).required(),
      notes: Joi.string().trim().max(500).allow("").default(""),
      guests: Joi.array().max(8).items(Joi.object({
        orderId: Joi.string().hex().length(24).required(),
        personId: Joi.string().hex().length(24).required()
      })).required()
    })).required()
  }).validate(req.body, { abortEarly: false });
  if(error) return fail(res, "Thông tin chia phòng không hợp lệ.");
  const roomCodes = new Set<string>();
  const assignedGuests = new Set<string>();
  const orderObjectIds = new Set<string>();
  for(const room of value.rooms) {
    const roomCode = room.code.toLocaleLowerCase("vi-VN");
    if(roomCodes.has(roomCode)) return fail(res, "Mã phòng không được trùng.");
    roomCodes.add(roomCode);
    if(room.guests.length > room.capacity) return fail(res, `Phòng ${room.code} vượt sức chứa.`);
    for(const guest of room.guests) {
      const key = roomingGuestKey(guest.orderId, guest.personId);
      if(assignedGuests.has(key)) return fail(res, "Mỗi hành khách chỉ được xếp vào một phòng.");
      assignedGuests.add(key);
      orderObjectIds.add(guest.orderId);
    }
  }
  if(value.hotelAssignmentId) {
    const assignment = validId(value.hotelAssignmentId) ? await PartnerAssignment.findOne({
      _id: value.hotelAssignmentId,
      departureId,
      status: { $nin: ["declined", "cancelled"] },
      deleted: false
    }).lean() : null;
    const partner = assignment?.partnerId ? await Partner.findOne({
      _id: assignment.partnerId,
      type: { $in: ["hotel", "supplier"] },
      status: "active",
      deleted: false
    }).lean() : null;
    if(!assignment || !partner) return fail(res, "Đơn vị lưu trú không thuộc lịch khởi hành này.");
  }
  if(assignedGuests.size) {
    const orderRows = await Order.find({
      _id: { $in: [...orderObjectIds] },
      deleted: false,
      status: { $ne: "cancel" },
      "items.departureId": departureId
    }).select("_id items").lean();
    const allowedOrders = new Map<string, any>();
    for(const order of orderRows) allowedOrders.set(String(order._id), order);
    const manifests = await Passenger.find({ orderId: { $in: [...orderObjectIds] } }).select("orderId passengers").lean();
    const personKeys = new Set<string>();
    for(const manifest of manifests) {
      for(const person of manifest.passengers || []) {
        if(person.personId) personKeys.add(roomingGuestKey(manifest.orderId, person.personId));
      }
    }
    for(const guestKey of assignedGuests) {
      const splitAt = guestKey.indexOf(":");
      const orderId = guestKey.slice(0, splitAt);
      const order = allowedOrders.get(orderId);
      if(!order || !personKeys.has(guestKey)) return fail(res, "Hành khách không thuộc danh sách của lịch khởi hành này.");
      const manifest = manifests.find((row: any) => String(row.orderId) === orderId);
      const person = manifest?.passengers?.find(row => String(row.personId) === guestKey.slice(splitAt + 1));
      const hasDeparture = (order.items || []).some(item =>
        String(item.departureId || "") === departureId &&
        (!person?.tourId || String(item.tourId || "") === String(person.tourId))
      );
      if(!hasDeparture) return fail(res, "Hành khách không thuộc danh sách của lịch khởi hành này.");
    }
  }
  let saved;
  try {
    if(value.version === 0) {
      saved = await RoomingList.create({
        departureId,
        hotelAssignmentId: value.hotelAssignmentId,
        rooms: value.rooms,
        version: 1
      });
    } else {
      saved = await RoomingList.findOneAndUpdate(
        { departureId, version: value.version },
        { $set: { hotelAssignmentId: value.hotelAssignmentId, rooms: value.rooms }, $inc: { version: 1 } },
        { new: true, runValidators: true }
      );
    }
  } catch(error) {
    if(error.code === 11000) return fail(res, "Danh sách phòng vừa được lưu ở nơi khác. Vui lòng tải lại.", 409);
    throw error;
  }
  if(!saved) return fail(res, "Danh sách phòng vừa được thay đổi. Vui lòng tải lại.", 409);
  await operations.audit("rooming.updated", req.account.id, departureId);
  reply(res, {
    departureId,
    version: saved.version,
    hotelAssignmentId: saved.hotelAssignmentId,
    rooms: saved.rooms
  });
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

