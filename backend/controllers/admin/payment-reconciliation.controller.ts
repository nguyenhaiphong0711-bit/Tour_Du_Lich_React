export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");
const Joi = require("joi");
const mongoose = require("mongoose");
const Order = require("../../models/order.model");
const Payment = require("../../models/payment.model");
const Reconciliation = require("../../models/payment-reconciliation.model");
const { Refund } = require("../../models/operations.model");
const AccountAdmin = require("../../models/account-admin.model");
const operations = require("../../helpers/operations.helper");
const { escapeRegex } = require("../../helpers/data.helper");
const { contextDto } = require("../../src/helpers/dto");

const openFilter = () => ({
  // Mongo's null match covers both older documents without this field and
  // newly created documents where Mongoose serialized an explicit null.
  paymentReviewResolvedAt: null,
  $or: [
    { paymentReview: true },
    { status: "cancel", $or: [{ paymentStatus: "paid" }, { paidAmount: { $gt: 0 } }] }
  ]
});

const permission = (req, res, next) => {
  if(!req.permissions.includes("finance-reconcile") && !req.permissions.includes("setting-manage")) {
    return fail(res, "Bạn không có quyền đối soát giao dịch.", 403);
  }
  next();
};

module.exports.permission = defineHandler(permission);

module.exports.getList = defineHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  const status = String(req.query.status || "open");
  const keyword = String(req.query.q || "").trim().slice(0, 100);
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000 || !["open", "resolved"].includes(status)) {
    return fail(res, "Bộ lọc đối soát không hợp lệ.");
  }
  const pageSize = 25;
  const orderFields = "code fullName phone total paidAmount paymentStatus paymentMethod status paymentReview stockReleased paymentReviewResolvedAt paymentReviewResolvedBy paymentReviewResolution paymentReviewNote paidAttempt paidAt updatedAt createdAt";
  const [summary] = await Order.aggregate([
    { $match: openFilter() },
    { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: { $ifNull: ["$paidAmount", 0] } } } }
  ]);
  let rows: Array<{ order: any; log: any }> = [];
  let total = 0;
  if(status === "open") {
    const match: Record<string, any> = openFilter();
    if(keyword) {
      const pattern = new RegExp(escapeRegex(keyword), "i");
      match.$and = [{ $or: [{ code: pattern }, { fullName: pattern }, { phone: pattern }] }];
    }
    const [orders, count] = await Promise.all([
      Order.find(match)
        .select(orderFields)
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      Order.countDocuments(match)
    ]);
    rows = orders.map(order => ({ order, log: null }));
    total = count;
  } else {
    const logMatch: Record<string, any> = {};
    if(keyword) {
      const pattern = new RegExp(escapeRegex(keyword), "i");
      const matchingOrders = await Order.find({
        $or: [{ code: pattern }, { fullName: pattern }, { phone: pattern }]
      }).select("_id").limit(10000).lean();
      logMatch.orderId = { $in: matchingOrders.map(order => order._id) };
    }
    const [logs, count] = await Promise.all([
      Reconciliation.find(logMatch)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      Reconciliation.countDocuments(logMatch)
    ]);
    const orders = logs.length
      ? await Order.find({ _id: { $in: logs.map(log => log.orderId) } }).select(orderFields).lean()
      : [];
    const orderById = new Map(orders.map(order => [String(order._id), order]));
    rows = logs.map(log => ({ order: orderById.get(String(log.orderId)), log }))
      .filter(row => Boolean(row.order));
    total = count;
  }
  const ids = rows.map(row => row.order._id);
  const [payments, refunds, accounts] = ids.length ? await Promise.all([
    Payment.find({ orderId: { $in: ids } })
      .select("orderId reference provider providerTransaction amount status paidAt createdAt")
      .sort({ createdAt: -1 })
      .lean(),
    Refund.find({ orderId: { $in: ids } }).select("orderId amount status reference completedAt").lean(),
    AccountAdmin.find({ _id: { $in: rows.map(row => row.log?.actor || row.order.paymentReviewResolvedBy).filter(Boolean) } })
      .select("fullName")
      .lean()
  ]) : [[], [], []];
  const paymentByOrder = new Map();
  for(const payment of payments) {
    const id = String(payment.orderId);
    if(!paymentByOrder.has(id)) paymentByOrder.set(id, []);
    paymentByOrder.get(id).push({
      id: String(payment._id), reference: payment.reference, provider: payment.provider,
      providerTransaction: payment.providerTransaction || "", amount: payment.amount,
      status: payment.status, paidAt: payment.paidAt || null, createdAt: payment.createdAt
    });
  }
  const refundByOrder = new Map<string, any>((refunds as any[]).map(refund => [String(refund.orderId), refund]));
  const accountById = new Map(accounts.map(account => [String(account._id), account.fullName]));
  const data = rows.map(({ order, log }) => {
    const orderPayments = paymentByOrder.get(String(order._id)) || [];
    const paidTransactions = orderPayments
      .filter(payment => payment.status === "paid")
      .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const refund = refundByOrder.get(String(order._id));
    let reviewReason = "Cần kiểm tra lịch sử giao dịch và chứng từ thanh toán.";
    if(order.status === "cancel" && Number(order.paidAmount || 0) > 0) {
      reviewReason = "Đơn đã hủy nhưng đã ghi nhận tiền thanh toán.";
    } else if(paidTransactions > Number(order.total || 0)) {
      reviewReason = "Tổng giao dịch thành công vượt giá trị đơn hàng.";
    } else if(order.stockReleased) {
      reviewReason = "Có giao dịch sau khi chỗ đã được hoàn lại.";
    }
    return {
      id: log ? String(log._id) : String(order._id),
      orderId: String(order._id),
      code: order.code || "",
      fullName: order.fullName || "",
      phone: order.phone || "",
      total: Number(order.total || 0),
      paidAmount: Number(order.paidAmount || 0),
      paymentStatus: order.paymentStatus || "unpaid",
      paymentMethod: order.paymentMethod || "",
      orderStatus: order.status || "initial",
      paymentReview: Boolean(order.paymentReview),
      reviewReason,
      paidAttempt: order.paidAttempt || "",
      paidAt: order.paidAt || null,
      updatedAt: order.updatedAt || order.createdAt,
      resolvedAt: log?.createdAt || order.paymentReviewResolvedAt || null,
      resolvedBy: accountById.get(String(log?.actor || order.paymentReviewResolvedBy)) || "",
      resolution: log?.resolution || order.paymentReviewResolution || "",
      resolutionNote: log?.note || order.paymentReviewNote || "",
      payments: orderPayments,
      refund: refund ? {
        amount: refund.amount,
        status: refund.status,
        reference: refund.reference || "",
        completedAt: refund.completedAt || null
      } : null
    };
  });
  const overview = summary || { count: 0, amount: 0 };
  res.json({
    code: "success",
    data: {
      ...contextDto(res.locals),
      items: data,
      status,
      page,
      pageSize,
      total,
      pageCount: Math.max(1, Math.ceil(total / pageSize)),
      openCount: overview.count,
      openAmount: overview.amount
    }
  });
});

const resolveSchema = Joi.object({
  resolution: Joi.string().valid("refund-completed", "no-refund-required").required(),
  note: Joi.string().trim().min(10).max(1000).required()
}).required();

module.exports.postResolve = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "Mã đơn không hợp lệ.");
  const { error, value } = resolveSchema.validate(req.body, { abortEarly: false });
  if(error) return fail(res, "Chọn kết quả đối soát và ghi rõ ghi chú tối thiểu 10 ký tự.");
  let result;
  try {
    result = await mongoose.connection.transaction(async session => {
      const order = await Order.findOne({ _id: req.params.id, ...openFilter() }).session(session);
      if(!order) return { error: "Khoản đối soát không tồn tại hoặc đã được xử lý." };
      if(value.resolution === "refund-completed") {
        const refund = await Refund.findOne({ orderId: order.id, status: "completed" }).session(session);
        if(!refund) return { error: "Chỉ xác nhận hoàn tiền khi hồ sơ hoàn tiền đã hoàn tất." };
      }
      const now = new Date();
      const updated = await Order.findOneAndUpdate(
        { _id: order.id, ...openFilter() },
        {
          $set: {
            paymentReview: false,
            paymentReviewResolvedAt: now,
            paymentReviewResolvedBy: req.account.id,
            paymentReviewResolution: value.resolution,
            paymentReviewNote: value.note
          }
        },
        { new: true, runValidators: true, session }
      );
      if(!updated) return { error: "Khoản đối soát vừa được một nhân viên khác xử lý." };
      await Reconciliation.create([{
        orderId: order.id,
        actor: req.account.id,
        resolution: value.resolution,
        note: value.note
      }], { session });
      await operations.auditChange({
        action: "payment.reconciled",
        actor: req.account.id,
        entityType: "order",
        entityId: order.id,
        before: { paymentReview: true, paymentStatus: order.paymentStatus, status: order.status },
        after: { paymentReview: false, paymentStatus: updated.paymentStatus, status: updated.status,
          resolution: value.resolution, resolvedAt: now },
        session
      });
      return { updated };
    });
  } catch(error) {
    return fail(res, "Chưa lưu được kết quả đối soát. Vui lòng tải lại danh sách.", 500);
  }
  if(result.error) return fail(res, result.error, 409);
  res.json({ code: "success", message: "Đã lưu kết quả đối soát." });
});
