export {};
const responseHelper = require("../../helpers/response.helper");
const Order = require("../../models/order.model");
const Customer = require("../../models/customer-account.model");
const {
  escapeRegex
} = require("../../helpers/data.helper");
module.exports.list = async (req: TourRequest, res: TourResponse) => {
  const keyword = String(req.query.keyword || "").trim().slice(0, 100);
  const filter = keyword ? {
    $or: [
      { fullName: new RegExp(escapeRegex(keyword), "i") },
      { email: new RegExp(escapeRegex(keyword), "i") },
      { phone: new RegExp(escapeRegex(keyword), "i") }
    ]
  } : {};
  const totalRecord = await Customer.countDocuments(filter);
  const limit = 12;
  const totalPage = Math.max(1, Math.ceil(totalRecord / limit));
  const page = Math.min(totalPage, Math.max(1, parseInt(req.query.page) || 1));
  const accounts = await Customer.find(filter).sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit).limit(limit).select("fullName email phone createdAt").lean();
  const accountIds = accounts.map((account: any) => String(account._id));
  const orderStats = accountIds.length ? await Order.aggregate([
    { $match: { customerId: { $in: accountIds }, deleted: false } },
    { $group: {
      _id: "$customerId",
      orderCount: { $sum: 1 },
      paidTotal: { $sum: { $cond: [{ $and: [{ $eq: ["$paymentStatus", "paid"] }, { $ne: ["$status", "cancel"] }] }, "$total", 0] } },
      lastOrder: { $max: "$createdAt" }
    } }
  ]) : [];
  const statsByCustomer = new Map<string, any>(orderStats.map((stat: any) => [String(stat._id), stat]));
  const customerList = accounts.map((account: any) => ({
    ...account,
    _id: account.phone || String(account._id),
    orderCount: statsByCustomer.get(String(account._id))?.orderCount || 0,
    paidTotal: statsByCustomer.get(String(account._id))?.paidTotal || 0,
    lastOrder: statsByCustomer.get(String(account._id))?.lastOrder || null,
    createdAtFormat: new Date(account.createdAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
  }));
  responseHelper.page(req, res, "admin/pages/user-list", {
    pageTitle: "Khách hàng",
    customerList: customerList,
    listCount: customerList.length,
    pagination: {
      page,
      limit,
      skip: (page - 1) * limit,
      totalRecord,
      totalPage: totalPage
    }
  });
};
