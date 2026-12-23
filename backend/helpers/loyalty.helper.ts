export {};
const Order = require("../models/order.model");
const Voucher = require("../models/customer-voucher.model");

module.exports.balance = async (customer, session?) => {
  const query = Order.find({
    customerId: customer.id,
    paymentStatus: "paid",
    status: { $ne: "cancel" },
    deleted: false
  }).select("total");
  if(session) {
    query.session(session);
  }
  const orders = await query;
  const earned = orders.reduce((sum, order) => sum + Math.floor(order.total / 10000), 0);
  return { earned, spent: customer.pointsSpent, available: Math.max(0, earned - customer.pointsSpent) };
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
  if(!customer || voucher.customerId !== customer.id || voucher.usedOrderId || voucher.expiresAt <= new Date()) {
    throw new Error("Voucher cá nhân không hợp lệ hoặc đã sử dụng.");
  }
  return {
    voucher,
    amount: Math.min(total, voucher.maxDiscount, Math.floor(total * voucher.percent / 100))
  };
};

module.exports.use = async (voucher, orderId, session) => {
  const result = await Voucher.updateOne({
    _id: voucher.id,
    usedOrderId: "",
    expiresAt: { $gt: new Date() }
  }, { $set: { usedOrderId: orderId } }, { session });
  if(result.modifiedCount !== 1) {
    throw new Error("Voucher đã được sử dụng.");
  }
};
