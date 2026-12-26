export {};

const Joi = require("joi");
const mongoose = require("mongoose");
const Payable = require("../../models/partner-payable.model");
const Partner = require("../../models/partner.model");
const Tour = require("../../models/tour.model");
const operations = require("../../helpers/operations.helper");
const fail = (res, message, status = 400) => res.status(status).json({ code: "error", message });
const pageSize = 30;
const filters = ["all", "overdue", "unpaid", "partial", "paid"];

const queryInput = req => {
  const page = Number(req.query.page || 1);
  const filter = String(req.query.filter || "all");
  const q = String(req.query.q || "").trim();
  const partnerId = String(req.query.partnerId || "");
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000 ||
    !filters.includes(filter) || q.length > 100 ||
    (partnerId && !mongoose.isValidObjectId(partnerId))) return null;
  return { page, filter, q, partnerId };
};

const balanceStages = () => [
  { $addFields: { balance: { $max: [0, { $subtract: ["$amount", { $ifNull: ["$paid", 0] }] }] } } },
  { $addFields: {
    overdue: { $and: [{ $gt: ["$balance", 0] }, { $lt: ["$dueAt", new Date()] }] },
    payableStatus: {
      $switch: {
        branches: [
          { case: { $lte: ["$balance", 0] }, then: "paid" },
          { case: { $gt: [{ $ifNull: ["$paid", 0] }, 0] }, then: "partial" }
        ],
        default: "unpaid"
      }
    }
  } }
];

const makeMatch = async input => {
  const match: any = {};
  if(input.partnerId) match.partnerId = input.partnerId;
  if(input.filter === "overdue") match.overdue = true;
  if(input.filter === "unpaid") {
    match.balance = { $gt: 0 };
    match.$or = [{ paid: { $exists: false } }, { paid: 0 }];
  }
  if(input.filter === "partial") {
    match.balance = { $gt: 0 };
    match.paid = { $gt: 0 };
  }
  if(input.filter === "paid") match.balance = { $lte: 0 };
  if(input.q) {
    const escaped = input.q.split("").map(char => "\\.^$|?*+()[]{}".includes(char) ? "\\" + char : char).join("");
    const pattern = new RegExp(escaped, "i");
    const [partners, tours] = await Promise.all([
      Partner.find({ name: pattern, deleted: false }).select("_id").limit(500).lean(),
      Tour.find({ name: pattern, deleted: false }).select("_id").limit(500).lean()
    ]);
    const search: any[] = [{ reference: pattern }];
    if(partners.length) search.push({ partnerId: { $in: partners.map(item => String(item._id)) } });
    if(tours.length) search.push({ tourId: { $in: tours.map(item => String(item._id)) } });
    match.$and = [...(match.$and || []), { $or: search }];
  }
  return match;
};

const defineHandler = (handler: (req: TourRequest, res: TourResponse, next: any) => any) => handler;

module.exports.get = defineHandler(async (req, res) => {
  const input = queryInput(req);
  if(!input) return fail(res, "Bộ lọc công nợ không hợp lệ.");
  const filteredMatch = await makeMatch(input);
  const [allSummary, filteredCount, rows] = await Promise.all([
    Payable.aggregate([
      ...balanceStages(),
      { $group: {
        _id: null,
        count: { $sum: 1 },
        amount: { $sum: "$amount" },
        paid: { $sum: { $ifNull: ["$paid", 0] } },
        balance: { $sum: "$balance" },
        overdueCount: { $sum: { $cond: ["$overdue", 1, 0] } },
        overdueBalance: { $sum: { $cond: ["$overdue", "$balance", 0] } }
      } }
    ]),
    Payable.aggregate([...balanceStages(), { $match: filteredMatch }, { $count: "count" }]),
    Payable.aggregate([
      ...balanceStages(),
      { $match: filteredMatch },
      { $sort: { dueAt: 1, createdAt: -1, _id: -1 } },
      { $skip: (input.page - 1) * pageSize },
      { $limit: pageSize },
      { $project: { partnerId: 1, tourId: 1, reference: 1, amount: 1, paid: 1, balance: 1, dueAt: 1, payments: 1, createdAt: 1 } }
    ])
  ]);
  const items = rows || [];
  const [partners, tours] = await Promise.all([
    Partner.find({ _id: { $in: items.map(item => item.partnerId) } }).select("name").lean(),
    Tour.find({ _id: { $in: items.map(item => item.tourId) } }).select("name").lean()
  ]);
  const partnerNames = new Map(partners.map(item => [String(item._id), item.name]));
  const tourNames = new Map(tours.map(item => [String(item._id), item.name]));
  const summary = allSummary[0] || { count: 0, amount: 0, paid: 0, balance: 0, overdueCount: 0, overdueBalance: 0 };
  res.json({ code: "success", data: {
    ...summary,
    filteredCount: filteredCount[0]?.count || 0,
    page: input.page,
    pageSize,
    items: items.map(item => ({
      ...item,
      id: String(item._id),
      partnerName: partnerNames.get(String(item.partnerId)) || "Đối tác đã xóa",
      tourName: tourNames.get(String(item.tourId)) || "Tour đã xóa",
      payments: (item.payments || []).map(payment => ({ ...payment, at: payment.at || null }))
    }))
  } });
});

module.exports.getExport = defineHandler(async (req, res) => {
  const input = queryInput(req);
  if(!input) return fail(res, "Bộ lọc công nợ không hợp lệ.");
  const match = await makeMatch(input);
  const rows = await Payable.aggregate([
    ...balanceStages(),
    { $match: match },
    { $sort: { dueAt: 1, createdAt: -1, _id: -1 } },
    { $limit: 10001 },
    { $project: { partnerId: 1, tourId: 1, reference: 1, amount: 1, paid: 1, balance: 1, dueAt: 1, payments: 1 } }
  ]);
  if(rows.length > 10000) return fail(res, "Kết quả vượt 10.000 dòng. Hãy lọc theo đối tác hoặc trạng thái rồi xuất lại.", 413);
  const [partners, tours] = await Promise.all([
    Partner.find({ _id: { $in: rows.map(item => item.partnerId) } }).select("name").lean(),
    Tour.find({ _id: { $in: rows.map(item => item.tourId) } }).select("name").lean()
  ]);
  const partnerNames = new Map(partners.map(item => [String(item._id), item.name]));
  const tourNames = new Map(tours.map(item => [String(item._id), item.name]));
  const cell = value => {
    let text = value == null ? "" : String(value);
    if(/^[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  const header = ["Mã chứng từ", "Đối tác", "Tour", "Phải trả", "Đã chi", "Còn phải trả", "Hạn trả", "Số lần chi"];
  const lines = [header, ...rows.map(item => [
    item.reference,
    partnerNames.get(String(item.partnerId)) || "Đối tác đã xóa",
    tourNames.get(String(item.tourId)) || "Tour đã xóa",
    item.amount,
    item.paid || 0,
    item.balance,
    item.dueAt ? new Date(item.dueAt).toISOString() : "",
    (item.payments || []).length
  ])].map(row => row.map(cell).join(","));
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", 'attachment; filename="partner-payables.csv"');
  res.send("\uFEFF" + lines.join("\r\n"));
});

module.exports.post = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    partnerId: Joi.string().hex().length(24).required(),
    tourId: Joi.string().hex().length(24).required(),
    reference: Joi.string().trim().min(3).max(100).required(),
    amount: Joi.number().integer().min(1).max(1000000000000).required(),
    dueAt: Joi.date().iso().required()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin công nợ không hợp lệ.");
  const [partner, tour] = await Promise.all([
    Partner.exists({ _id: value.partnerId, deleted: false }),
    Tour.exists({ _id: value.tourId, deleted: false })
  ]);
  if(!partner || !tour) return fail(res, "Không tìm thấy đối tác hoặc tour.", 404);
  try {
    const item = await Payable.create({ ...value, createdBy: req.account.id });
    await operations.audit("payable.created", req.account.id, item.id);
    res.status(201).json({ code: "success", data: item });
  } catch(error) {
    if(error.code === 11000) return fail(res, "Mã chứng từ đã tồn tại.", 409);
    throw error;
  }
});

module.exports.postByIdPayments = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const { error, value } = Joi.object({
    reference: Joi.string().trim().min(3).max(100).required(),
    amount: Joi.number().integer().min(1).max(1000000000000).required()
  }).validate(req.body);
  if(error) return fail(res, "Khoản chi không hợp lệ.");
  const item = await Payable.findOneAndUpdate({
    _id: req.params.id,
    "payments.reference": { $ne: value.reference },
    $expr: { $lte: [{ $add: ["$paid", value.amount] }, "$amount"] }
  }, {
    $inc: { paid: value.amount },
    $push: { payments: { ...value, actor: req.account.id, at: new Date() } }
  }, { new: true });
  if(!item) return fail(res, "Khoản chi trùng, vượt công nợ hoặc không tìm thấy.", 409);
  await operations.audit("payable.payment", req.account.id, item.id, value.reference);
  res.json({ code: "success", data: item });
});

