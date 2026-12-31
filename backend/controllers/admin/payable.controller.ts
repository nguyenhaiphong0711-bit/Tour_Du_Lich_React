export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");

const Joi = require("joi");
const mongoose = require("mongoose");
const Payable = require("../../models/partner-payable.model");
const Partner = require("../../models/partner.model");
const Tour = require("../../models/tour.model");
const Expense = require("../../models/tour-expense.model");
const operations = require("../../helpers/operations.helper");
const pageSize = 30;
const filters = ["all", "overdue", "unpaid", "partial", "paid"];
const pendingPaymentAmount = {
  $sum: {
    $map: {
      input: {
        $filter: {
          input: { $ifNull: ["$paymentRequests", []] },
          as: "paymentRequest",
          cond: { $eq: ["$$paymentRequest.status", "pending"] }
        }
      },
      as: "paymentRequest",
      in: { $ifNull: ["$$paymentRequest.amount", 0] }
    }
  }
};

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
      { $project: { partnerId: 1, tourId: 1, sourceExpenseId: 1, sourceExpenseTitle: 1, reference: 1, amount: 1, paid: 1, balance: 1, dueAt: 1, payments: 1, paymentRequests: 1, createdAt: 1 } }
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
      { $project: { partnerId: 1, tourId: 1, sourceExpenseId: 1, sourceExpenseTitle: 1, reference: 1, amount: 1, paid: 1, balance: 1, dueAt: 1, payments: 1 } }
  ]);
  if(rows.length > 10000) return fail(res, "Kết quả vượt 10.000 dòng. Hãy lọc theo đối tác hoặc trạng thái rồi xuất lại.", 413);
  const [partners, tours] = await Promise.all([
    Partner.find({ _id: { $in: rows.map(item => item.partnerId) } }).select("name").lean(),
    Tour.find({ _id: { $in: rows.map(item => item.tourId) } }).select("name").lean()
  ]);
  const partnerNames = new Map(partners.map(item => [String(item._id), item.name]));
  const tourNames = new Map(tours.map(item => [String(item._id), item.name]));
  const excel = await require("../../helpers/excel-report.helper").create({
    title: "BÁO CÁO CÔNG NỢ ĐỐI TÁC",
    subtitle: "Xuất lúc " + new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }),
    columns: [
      { key: "reference", header: "Mã chứng từ", type: "text", width: 22 },
      { key: "partner", header: "Đối tác", width: 28 }, { key: "tour", header: "Tour", width: 28 },
      { key: "amount", header: "Phải trả (VND)", type: "money", width: 18 },
      { key: "paid", header: "Đã chi (VND)", type: "money", width: 18 },
      { key: "balance", header: "Còn phải trả (VND)", type: "money", width: 20 },
      { key: "dueAt", header: "Hạn trả", type: "date", width: 20 }, { key: "paymentCount", header: "Số lần chi", width: 14 }
    ],
    rows: rows.map(item => ({ reference: item.reference, partner: partnerNames.get(String(item.partnerId)) || "Đối tác đã xóa", tour: tourNames.get(String(item.tourId)) || "Tour đã xóa", amount: item.amount, paid: item.paid || 0, balance: item.balance, dueAt: item.dueAt || null, paymentCount: (item.payments || []).length })),
    totals: { reference: "TỔNG CỘNG", amount: rows.reduce((sum, item) => sum + item.amount, 0), paid: rows.reduce((sum, item) => sum + (item.paid || 0), 0), balance: rows.reduce((sum, item) => sum + item.balance, 0) }
  });
  res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.set("Content-Disposition", 'attachment; filename="bao-cao-cong-no-doi-tac.xlsx"');
  res.send(excel);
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

module.exports.postFromExpense = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    expenseId: Joi.string().hex().length(24).required(),
    reference: Joi.string().trim().min(3).max(100).required(),
    dueAt: Joi.date().iso().required()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin công nợ từ chi phí không hợp lệ.");

  const sourceExpenseId = new mongoose.Types.ObjectId(value.expenseId);
  const existing = await Payable.findOne({ sourceExpenseId });
  if(existing) return res.json({ code: "success", data: existing });

  const session = await mongoose.startSession();
  let payable = null;
  let created = false;
  try {
    await session.withTransaction(async () => {
      const expense = await Expense.findOne({ _id: sourceExpenseId, deleted: false }).session(session);
      if(!expense) throw Object.assign(new Error("Không tìm thấy chi phí nguồn."), { status: 404 });
      if(expense.payableId) {
        payable = await Payable.findById(expense.payableId).session(session);
        if(payable) return;
        throw Object.assign(new Error("Chi phí đã có liên kết công nợ không hợp lệ."), { status: 409 });
      }
      if(!expense.partnerId || !Number.isSafeInteger(expense.actual) || expense.actual < 1) {
        throw Object.assign(new Error("Chi phí cần có nhà cung cấp và số thực chi lớn hơn 0."), { status: 400 });
      }

      const [partner, tour] = await Promise.all([
        Partner.exists({ _id: expense.partnerId, deleted: false }).session(session),
        Tour.exists({ _id: expense.tourId, deleted: false }).session(session)
      ]);
      if(!partner || !tour) {
        throw Object.assign(new Error("Nhà cung cấp hoặc tour của khoản chi không còn tồn tại."), { status: 404 });
      }

      [payable] = await Payable.create([{
        partnerId: String(expense.partnerId),
        tourId: String(expense.tourId),
        sourceExpenseId,
        sourceExpenseTitle: expense.title,
        reference: value.reference,
        amount: expense.actual,
        dueAt: value.dueAt,
        createdBy: req.account.id,
        isDemo: Boolean(expense.isDemo)
      }], { session });

      const linked = await Expense.updateOne(
        { _id: expense._id, deleted: false, payableId: { $in: ["", null] } },
        { $set: { payableId: String(payable._id) } },
        { session }
      );
      if(!linked.matchedCount) {
        throw Object.assign(new Error("Chi phí vừa được liên kết với một công nợ khác."), { status: 409 });
      }

      await operations.audit("payable.created-from-expense", req.account.id, payable.id, String(expense._id), session);
      created = true;
    });
    return res.status(created ? 201 : 200).json({ code: "success", data: payable });
  } catch(error) {
    if(error.code === 11000) {
      const linked = await Payable.findOne({ sourceExpenseId });
      if(linked) return res.json({ code: "success", data: linked });
      return fail(res, "Mã chứng từ đã tồn tại.", 409);
    }
    return fail(res, error.message || "Không tạo được công nợ từ chi phí.", error.status || 400);
  } finally {
    await session.endSession();
  }
});

module.exports.postByIdPaymentRequests = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "ID công nợ không hợp lệ.");
  const { error, value } = Joi.object({
    reference: Joi.string().trim().min(3).max(100).required(),
    amount: Joi.number().integer().min(1).max(1000000000000).required(),
    note: Joi.string().trim().min(3).max(1000).required()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin đề nghị chi không hợp lệ.");

  let result = null;
  let created = false;
  try {
    result = await mongoose.connection.transaction(async session => {
      const payable = await Payable.findById(req.params.id).session(session);
      if(!payable) throw Object.assign(new Error("Không tìm thấy khoản công nợ."), { status: 404 });

      const existingRequest = payable.paymentRequests.find(item => item.reference === value.reference);
      if(existingRequest) {
        if(existingRequest.amount === value.amount && existingRequest.note === value.note &&
          String(existingRequest.requestedBy) === String(req.account.id)) {
          return existingRequest;
        }
        throw Object.assign(new Error("Mã chứng từ đã được dùng cho một đề nghị khác."), { status: 409 });
      }
      if(payable.payments.some(item => item.reference === value.reference)) {
        throw Object.assign(new Error("Mã chứng từ đã được ghi nhận trong sổ chi."), { status: 409 });
      }

      const pendingTotal = payable.paymentRequests
        .filter(item => item.status === "pending")
        .reduce((sum, item) => sum + Number(item.amount || 0), 0);
      const balance = Math.max(0, payable.amount - payable.paid);
      if(value.amount + pendingTotal > balance) {
        throw Object.assign(new Error("Tổng đề nghị đang chờ vượt số dư công nợ."), { status: 409 });
      }

      payable.paymentRequests.push({
        ...value,
        status: "pending",
        requestedBy: String(req.account.id),
        requestedAt: new Date()
      });
      await payable.save({ session });
      const paymentRequest = payable.paymentRequests[payable.paymentRequests.length - 1];
      await operations.audit("payable.payment-requested", req.account.id, payable.id, value.reference, session);
      created = true;
      return paymentRequest;
    });
    return res.status(created ? 201 : 200).json({
      code: "success",
      data: {
        id: String(result._id),
        reference: result.reference,
        amount: result.amount,
        status: result.status,
        requestedAt: result.requestedAt
      }
    });
  } catch(error) {
    return fail(res, error.message || "Không tạo được đề nghị chi.", error.status || 409);
  }
});

module.exports.postByIdPayments = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "ID không hợp lệ.");
  if(!req.permissions.includes("finance-reconcile") && !req.permissions.includes("setting-manage")) {
    return fail(res, "Chỉ người có quyền tài chính mới được ghi khoản chi trực tiếp.", 403);
  }
  const { error, value } = Joi.object({
    reference: Joi.string().trim().min(3).max(100).required(),
    amount: Joi.number().integer().min(1).max(1000000000000).required()
  }).validate(req.body);
  if(error) return fail(res, "Khoản chi không hợp lệ.");
  const item = await Payable.findOneAndUpdate({
    _id: req.params.id,
    "payments.reference": { $ne: value.reference },
    "paymentRequests.reference": { $ne: value.reference },
    $expr: {
      $lte: [
        { $add: [{ $add: [{ $ifNull: ["$paid", 0] }, value.amount] }, pendingPaymentAmount] },
        "$amount"
      ]
    }
  }, {
    $inc: { paid: value.amount },
    $push: { payments: { ...value, actor: req.account.id, at: new Date() } }
  }, { new: true });
  if(!item) return fail(res, "Khoản chi trùng, vượt công nợ hoặc không tìm thấy.", 409);
  await operations.audit("payable.payment", req.account.id, item.id, value.reference);
  res.json({ code: "success", data: item });
});

