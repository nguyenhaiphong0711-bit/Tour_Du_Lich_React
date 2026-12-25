export {};
const Order = require("../models/order.model");
const Voucher = require("../models/customer-voucher.model");
const { Refund } = require("../models/operations.model");

const paidAmountAfterRefund = (order, refundedAmount = 0) => {
  const total = Math.max(0, Number(order.total) || 0);
  const recorded = Number(order.paidAmount) || 0;
  const paid = Math.min(total, recorded > 0 ? recorded : total);
  return Math.max(0, paid - Math.max(0, Number(refundedAmount) || 0));
};

const completedRefunds = async (orderIds, session) => {
  if(!orderIds.length) {
    return new Map();
  }
  let query = Refund.find({
    orderId: { $in: orderIds },
    status: "completed"
  }).select("orderId amount");
  if(session) {
    query = query.session(session);
  }
  const refunds = await query.lean();
  const totals = new Map();
  for(const refund of refunds) {
    const id = String(refund.orderId);
    totals.set(id, (totals.get(id) || 0) + (Number(refund.amount) || 0));
  }
  return totals;
};

module.exports.pointsForOrder = (order, refundedAmount = 0) =>
  Math.floor(paidAmountAfterRefund(order, refundedAmount) / 10000);

module.exports.balance = async (customer, session?) => {
  const filter = {
    customerId: customer.id,
    paymentStatus: "paid",
    status: "done",
    deleted: false
  };
  let query = Order.find(filter).select("total paidAmount");
  if(session) {
    query = query.session(session);
  }
  const orders = await query.lean();
  const refunds = await completedRefunds(orders.map(order => order._id), session);
  const earned = orders.reduce((sum, order) =>
    sum + module.exports.pointsForOrder(order, refunds.get(String(order._id)) || 0), 0
  );
  const spent = Math.max(0, Number(customer.pointsSpent) || 0);
  return {
    earned,
    spent,
    available: Math.max(0, earned - spent)
  };
};

module.exports.history = async customer => {
  const [orders, vouchers] = await Promise.all([
    Order.find({
      customerId: customer.id,
      paymentStatus: "paid",
      status: "done",
      deleted: false
    }).select("code total paidAmount updatedAt paidAt createdAt")
      .sort({ updatedAt: -1, _id: -1 }).limit(100).lean(),
    Voucher.find({ customerId: customer.id })
      .select("code percent maxDiscount expiresAt usedOrderId reservedOrderId createdAt")
      .sort({ createdAt: -1, _id: -1 }).limit(100).lean()
  ]);
  const refunds = await completedRefunds(orders.map(order => order._id), undefined);
  const earned = orders.map(order => ({
    id: "order:" + String(order._id),
    type: "earned",
    points: module.exports.pointsForOrder(order, refunds.get(String(order._id)) || 0),
    title: "Điểm từ đơn " + order.code,
    reference: order.code,
    createdAt: order.updatedAt || order.paidAt || order.createdAt
  })).filter(entry => entry.points > 0);
  const redeemed = vouchers.map(voucher => ({
    id: "voucher:" + String(voucher._id),
    type: "redeemed",
    points: -100,
    title: "Đổi điểm lấy voucher " + voucher.code,
    reference: voucher.code,
    createdAt: voucher.createdAt
  }));
  return [...earned, ...redeemed]
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, 100);
};

module.exports.discount = async (code, customer, total, session?) => {
  if(!code) {
    return null;
  }
  let query = Voucher.findOne({ code: String(code).toUpperCase() });
  if(session) {
    query = query.session(session);
  }
  const voucher = await query;
  if(!voucher) {
    return null;
  }
  if(!customer || voucher.customerId !== customer.id || voucher.usedOrderId ||
    voucher.reservedOrderId || voucher.expiresAt <= new Date()) {
    throw new Error("Voucher cá nhân không hợp lệ, đã được giữ chỗ hoặc đã sử dụng.");
  }
  return {
    voucher,
    amount: Math.min(total, voucher.maxDiscount, Math.floor(total * voucher.percent / 100))
  };
};

// Đơn giữ voucher trong lúc chờ thanh toán; chỉ đánh dấu đã dùng khi thu đủ tiền.
module.exports.use = async (voucher, orderId, session) => {
  const result = await Voucher.updateOne({
    _id: voucher.id,
    usedOrderId: "",
    $or: [{ reservedOrderId: "" }, { reservedOrderId: { $exists: false } }],
    expiresAt: { $gt: new Date() }
  }, { $set: { reservedOrderId: String(orderId) } }, { session });
  if(result.modifiedCount !== 1) {
    throw new Error("Voucher đã được dùng hoặc đang được giữ cho đơn khác.");
  }
};

module.exports.commit = async (orderId, session) => {
  const result = await Voucher.updateOne({
    reservedOrderId: String(orderId),
    usedOrderId: ""
  }, {
    $set: { usedOrderId: String(orderId), reservedOrderId: "" }
  }, { session });
  return result.modifiedCount === 1;
};

module.exports.release = async (orderId, session) => {
  let orderQuery = Order.findById(orderId).select("paymentStatus paidAmount");
  if(session) {
    orderQuery = orderQuery.session(session);
  }
  const order = await orderQuery;
  const conditions: Record<string, any>[] = [{
    reservedOrderId: String(orderId),
    usedOrderId: ""
  }];
  // Các voucher được giữ bởi phiên bản cũ được đánh dấu used ngay lúc tạo đơn.
  if(order && order.paymentStatus !== "paid" && !(Number(order.paidAmount) > 0)) {
    conditions.push({
      usedOrderId: String(orderId),
      $or: [{ reservedOrderId: "" }, { reservedOrderId: { $exists: false } }]
    });
  }
  const result = await Voucher.updateMany({
    $or: conditions
  }, {
    $set: { reservedOrderId: "", usedOrderId: "" }
  }, { session });
  return result.modifiedCount > 0;
};
