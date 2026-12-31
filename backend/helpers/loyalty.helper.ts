export {};
const Order = require("../models/order.model");
const Voucher = require("../models/customer-voucher.model");
const LoyaltyPolicy = require("../models/loyalty-policy.model");
const { Refund } = require("../models/operations.model");

const DEFAULT_TIERS = [
  { key: "member", name: "Member", minSpend: 0, multiplier: 1, benefits: [] },
  { key: "silver", name: "Silver", minSpend: 10000000, multiplier: 1.2, benefits: [] },
  { key: "gold", name: "Gold", minSpend: 30000000, multiplier: 1.5, benefits: [] },
  { key: "platinum", name: "Platinum", minSpend: 70000000, multiplier: 2, benefits: [] },
  { key: "diamond", name: "Diamond", minSpend: 150000000, multiplier: 2.5, benefits: [] }
];

const DEFAULT_POLICY = {
  active: true,
  pointsPerVnd: 10000,
  redemptionPoints: 100,
  voucherPercent: 5,
  voucherMaxDiscount: 500000,
  voucherValidityDays: 30,
  tiers: DEFAULT_TIERS
};

const paidAmountAfterRefund = (order, refundedAmount = 0) => {
  const total = Math.max(0, Number(order.total) || 0);
  const recorded = Number(order.paidAmount) || 0;
  const paid = Math.min(total, recorded > 0 ? recorded : total);
  return Math.max(0, paid - Math.max(0, Number(refundedAmount) || 0));
};

const completedRefunds = async (orderIds, session) => {
  if(!orderIds.length) return new Map();
  let query = Refund.find({ orderId: { $in: orderIds }, status: "completed" }).select("orderId amount");
  if(session) query = query.session(session);
  const refunds = await query.lean();
  const totals = new Map();
  for(const refund of refunds) {
    const id = String(refund.orderId);
    totals.set(id, (totals.get(id) || 0) + (Number(refund.amount) || 0));
  }
  return totals;
};

module.exports.getPolicy = async session => {
  let query = LoyaltyPolicy.findOne({ key: "default" });
  if(session) query = query.session(session);
  const stored = await query.lean();
  const policy = { ...DEFAULT_POLICY, ...(stored || {}), id: stored ? String(stored._id) : "" };
  if(!Array.isArray(policy.tiers) || policy.tiers.length !== DEFAULT_TIERS.length) {
    policy.tiers = DEFAULT_TIERS;
  } else {
    policy.tiers = policy.tiers.map(tier => ({ ...tier, benefits: Array.isArray(tier.benefits) ? tier.benefits : [] }));
  }
  return policy;
};

const netSpendForCustomer = async (customerId, session) => {
  let query = Order.find({
    customerId: String(customerId),
    paymentStatus: "paid",
    status: "done",
    deleted: false
  }).select("total paidAmount");
  if(session) query = query.session(session);
  const orders = await query.lean();
  const refunds = await completedRefunds(orders.map(order => order._id), session);
  return orders.reduce((total, order) =>
    total + paidAmountAfterRefund(order, refunds.get(String(order._id)) || 0), 0
  );
};

const tierProgress = (spend, policy) => {
  const tiers = [...(policy.tiers || DEFAULT_TIERS)].sort((left, right) => left.minSpend - right.minSpend);
  let current = tiers[0] || DEFAULT_TIERS[0];
  for(const tier of tiers) {
    if(spend >= tier.minSpend) current = tier;
  }
  const next = tiers.find(tier => tier.minSpend > current.minSpend) || null;
  const span = next ? next.minSpend - current.minSpend : 0;
  const progress = next && span > 0 ? Math.max(0, Math.min(100, ((spend - current.minSpend) / span) * 100)) : 100;
  return {
    spend,
    current,
    next,
    remaining: next ? Math.max(0, next.minSpend - spend) : 0,
    progressPercent: Number(progress.toFixed(1))
  };
};

module.exports.tierForSpend = (spend, policy) => tierProgress(Math.max(0, Number(spend) || 0), policy || DEFAULT_POLICY);

module.exports.tierForCustomer = async (customerId, session) => {
  const [policy, spend] = await Promise.all([
    module.exports.getPolicy(session),
    netSpendForCustomer(customerId, session)
  ]);
  return { ...tierProgress(spend, policy), policy };
};

module.exports.syncTier = async (customerId, session, source = "recalculation") => {
  const CustomerAccount = require("../models/customer-account.model");
  for(let attempt = 0; attempt < 4; attempt++) {
    let accountQuery = CustomerAccount.findById(customerId);
    if(session) accountQuery = accountQuery.session(session);
    const account = await accountQuery;
    if(!account) return null;
    const snapshot = await module.exports.tierForCustomer(account.id, session);
    const currentKey = account.loyaltyTier || "member";
    const version = Number(account.loyaltyTierVersion) || 0;
    const changedAt = new Date();
    const update: Record<string, any> = { $set: { loyaltySpend: snapshot.spend } };
    if(currentKey !== snapshot.current.key) {
      update.$set.loyaltyTier = snapshot.current.key;
      update.$set.loyaltyTierSince = changedAt;
      update.$inc = { loyaltyTierVersion: 1 };
      update.$push = {
        loyaltyTierHistory: {
          $each: [{ fromKey: currentKey, toKey: snapshot.current.key, spend: snapshot.spend, source: String(source).slice(0, 40), changedAt }],
          $slice: -100
        }
      };
    }
    const versionFilter = version === 0
      ? { $or: [{ loyaltyTierVersion: 0 }, { loyaltyTierVersion: { $exists: false } }] }
      : { loyaltyTierVersion: version };
    const result = await CustomerAccount.updateOne({ _id: account._id, ...versionFilter }, update, { session });
    if(result.matchedCount === 1) {
      return {
        ...snapshot,
        history: currentKey === snapshot.current.key
          ? (account.loyaltyTierHistory || []).slice(-20).reverse()
          : [{ fromKey: currentKey, toKey: snapshot.current.key, spend: snapshot.spend, source, changedAt }, ...(account.loyaltyTierHistory || []).slice(-19).reverse()]
      };
    }
    if(session) throw new Error("Hạng khách hàng thay đổi đồng thời; vui lòng thử lại.");
  }
  throw new Error("Không thể đồng bộ hạng khách hàng sau nhiều lần thử.");
};

module.exports.snapshotCompletedOrder = async (order, session) => {
  if(!order || order.status !== "done" || order.paymentStatus !== "paid" || !order.customerId) return null;
  if(order.rewardPointsPerVnd !== undefined && order.rewardPointsPerVnd !== null) {
    if(order.rewardMultiplier === undefined || order.rewardMultiplier === null) {
      order.rewardMultiplier = 1;
      await order.save({ session });
    }
    await module.exports.syncTier(order.customerId, session, "order_completed");
    return { multiplier: Number(order.rewardMultiplier) || 1 };
  }
  const snapshot = await module.exports.tierForCustomer(order.customerId, session);
  const multiplier = Math.max(1, Number(snapshot.current.multiplier) || 1);
  order.rewardPointsPerVnd = snapshot.policy.active ? snapshot.policy.pointsPerVnd / multiplier : 0;
  order.rewardMultiplier = multiplier;
  await order.save({ session });
  await module.exports.syncTier(order.customerId, session, "order_completed");
  return { multiplier, tier: snapshot.current.key };
};

module.exports.pointsForOrder = (order, refundedAmount = 0, rate = 10000) => {
  const pointsPerVnd = Number(rate);
  if(!Number.isFinite(pointsPerVnd) || pointsPerVnd <= 0) return 0;
  const rawPoints = paidAmountAfterRefund(order, refundedAmount) / pointsPerVnd;
  const roundingTolerance = Math.max(1e-9, Math.abs(rawPoints) * Number.EPSILON * 4);
  return Math.floor(rawPoints + roundingTolerance);
};

const orderRate = (order, policy) => {
  if(order.rewardPointsPerVnd !== undefined && order.rewardPointsPerVnd !== null) {
    return Number(order.rewardPointsPerVnd);
  }
  return policy.active ? policy.pointsPerVnd : 0;
};

module.exports.balance = async (customer, session) => {
  const filter = { customerId: customer.id, paymentStatus: "paid", status: "done", deleted: false };
  let query = Order.find(filter).select("total paidAmount rewardPointsPerVnd");
  if(session) query = query.session(session);
  const [orders, policy] = await Promise.all([query.lean(), module.exports.getPolicy(session)]);
  const refunds = await completedRefunds(orders.map(order => order._id), session);
  const earned = orders.reduce((sum, order) =>
    sum + module.exports.pointsForOrder(order, refunds.get(String(order._id)) || 0, orderRate(order, policy)), 0
  );
  const spent = Math.max(0, Number(customer.pointsSpent) || 0);
  return { earned, spent, available: Math.max(0, earned - spent) };
};

module.exports.history = async customer => {
  const [orders, vouchers, policy] = await Promise.all([
    Order.find({ customerId: customer.id, paymentStatus: "paid", status: "done", deleted: false })
      .select("code total paidAmount rewardPointsPerVnd rewardMultiplier updatedAt paidAt createdAt")
      .sort({ updatedAt: -1, _id: -1 }).limit(100).lean(),
    Voucher.find({ customerId: customer.id })
      .select("code percent pointsCost maxDiscount expiresAt usedOrderId reservedOrderId createdAt")
      .sort({ createdAt: -1, _id: -1 }).limit(100).lean(),
    module.exports.getPolicy()
  ]);
  const refunds = await completedRefunds(orders.map(order => order._id), undefined);
  const earned = orders.map(order => ({
    id: "order:" + String(order._id),
    type: "earned",
    points: module.exports.pointsForOrder(order, refunds.get(String(order._id)) || 0, orderRate(order, policy)),
    title: "Điểm từ đơn " + order.code + " · x" + (Number(order.rewardMultiplier) || 1),
    reference: order.code,
    createdAt: order.updatedAt || order.paidAt || order.createdAt
  })).filter(entry => entry.points > 0);
  const redeemed = vouchers.map(voucher => ({
    id: "voucher:" + String(voucher._id),
    type: "redeemed",
    points: -Math.max(0, Number(voucher.pointsCost) || 100),
    title: "Đổi điểm lấy voucher " + voucher.code,
    reference: voucher.code,
    createdAt: voucher.createdAt
  }));
  return [...earned, ...redeemed]
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, 100);
};

module.exports.discount = async (code, customer, total, session) => {
  if(!code) return null;
  let query = Voucher.findOne({ code: String(code).toUpperCase() });
  if(session) query = query.session(session);
  const voucher = await query;
  if(!voucher) return null;
  if(!customer || voucher.customerId !== customer.id || voucher.usedOrderId ||
    voucher.reservedOrderId || voucher.expiresAt <= new Date()) {
    throw new Error("Voucher cá nhân không hợp lệ, đã được giữ chỗ hoặc đã sử dụng.");
  }
  return { voucher, amount: Math.min(total, voucher.maxDiscount, Math.floor(total * voucher.percent / 100)) };
};

module.exports.use = async (voucher, orderId, session) => {
  const result = await Voucher.updateOne({
    _id: voucher.id,
    usedOrderId: "",
    $or: [{ reservedOrderId: "" }, { reservedOrderId: { $exists: false } }],
    expiresAt: { $gt: new Date() }
  }, { $set: { reservedOrderId: String(orderId) } }, { session });
  if(result.modifiedCount !== 1) throw new Error("Voucher đã được dùng hoặc đang được giữ cho đơn khác.");
};

module.exports.commit = async (orderId, session) => {
  const result = await Voucher.updateOne({
    reservedOrderId: String(orderId),
    usedOrderId: ""
  }, { $set: { usedOrderId: String(orderId), reservedOrderId: "" } }, { session });
  return result.modifiedCount === 1;
};

module.exports.release = async (orderId, session) => {
  let orderQuery = Order.findById(orderId).select("paymentStatus paidAmount");
  if(session) orderQuery = orderQuery.session(session);
  const order = await orderQuery;
  const conditions: Record<string, any>[] = [
    { reservedOrderId: String(orderId), usedOrderId: "" }
  ];
  if(order && order.paymentStatus !== "paid" && !(Number(order.paidAmount) > 0)) {
    conditions.push({ usedOrderId: String(orderId), $or: [{ reservedOrderId: "" }, { reservedOrderId: { $exists: false } }] });
  }
  const result = await Voucher.updateMany({ $or: conditions }, { $set: { reservedOrderId: "", usedOrderId: "" } }, { session });
  return result.modifiedCount > 0;
};
