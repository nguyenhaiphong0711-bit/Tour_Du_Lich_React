export {};
const Order = require("../models/order.model");
const Expense = require("../models/tour-expense.model");

module.exports.report = async (from, to) => {
  const paid = {
    deleted: false,
    paymentStatus: "paid",
    status: { $ne: "cancel" },
    $expr: { $and: [
      { $gte: [{ $ifNull: ["$paidAt", "$createdAt"] }, from] },
      { $lt: [{ $ifNull: ["$paidAt", "$createdAt"] }, to] }
    ] }
  };
  const gross = { $add: [
    { $multiply: [{ $ifNull: ["$items.quantityAdult", 0] }, { $ifNull: ["$items.priceNewAdult", 0] }] },
    { $multiply: [{ $ifNull: ["$items.quantityChildren", 0] }, { $ifNull: ["$items.priceNewChildren", 0] }] },
    { $multiply: [{ $ifNull: ["$items.quantityBaby", 0] }, { $ifNull: ["$items.priceNewBaby", 0] }] }
  ] };
  const [sales, costs, months, monthlyCosts] = await Promise.all([
    Order.aggregate([
      { $match: paid }, { $unwind: "$items" },
      { $addFields: { lineGross: gross } },
      { $group: {
        _id: "$items.tourId",
        name: { $first: "$items.name" },
        revenue: { $sum: { $cond: [
          { $gt: [{ $ifNull: ["$subTotal", 0] }, 0] },
          { $multiply: ["$lineGross", { $divide: ["$total", "$subTotal"] }] },
          "$lineGross"
        ] } }
      } }
    ]),
    Expense.aggregate([
      { $match: { deleted: false, incurredAt: { $gte: from, $lt: to } } },
      { $group: { _id: "$tourId", planned: { $sum: "$planned" }, actual: { $sum: "$actual" } } }
    ]),
    Order.aggregate([
      { $match: paid },
      { $group: {
        _id: { $dateToString: {
          format: "%Y-%m", date: { $ifNull: ["$paidAt", "$createdAt"] }, timezone: "Asia/Ho_Chi_Minh"
        } },
        revenue: { $sum: "$total" }, orders: { $sum: 1 }
      } },
      { $sort: { _id: 1 } }
    ]),
    Expense.aggregate([
      { $match: { deleted: false, incurredAt: { $gte: from, $lt: to } } },
      { $group: {
        _id: { $dateToString: { format: "%Y-%m", date: "$incurredAt", timezone: "Asia/Ho_Chi_Minh" } },
        actual: { $sum: "$actual" }, planned: { $sum: "$planned" }
      } }
    ])
  ]);
  const rows = new Map();
  for(const sale of sales) {
    rows.set(String(sale._id), {
      tourId: String(sale._id), name: sale.name || "Tour", revenue: Math.round(sale.revenue),
      planned: 0, actual: 0
    });
  }
  for(const cost of costs) {
    const key = String(cost._id);
    const row = rows.get(key) || { tourId: key, name: "Tour " + key, revenue: 0, planned: 0, actual: 0 };
    row.planned = cost.planned;
    row.actual = cost.actual;
    rows.set(key, row);
  }
  const tours = Array.from(rows.values()).map(row => ({ ...row, profit: row.revenue - row.actual }));
  const totals = tours.reduce((sum, row) => ({
    revenue: sum.revenue + row.revenue,
    planned: sum.planned + row.planned,
    actual: sum.actual + row.actual,
    profit: sum.profit + row.profit
  }), { revenue: 0, planned: 0, actual: 0, profit: 0 });
  const monthRows = new Map();
  for(const month of months) {
    monthRows.set(month._id, { ...month, actual: 0, planned: 0 });
  }
  for(const cost of monthlyCosts) {
    const row = monthRows.get(cost._id) || { _id: cost._id, revenue: 0, orders: 0 };
    row.actual = cost.actual;
    row.planned = cost.planned;
    monthRows.set(cost._id, row);
  }
  const monthly = Array.from(monthRows.values())
    .map(row => ({ ...row, profit: row.revenue - row.actual }))
    .sort((a, b) => a._id.localeCompare(b._id));
  return { tours, totals, months: monthly };
};
