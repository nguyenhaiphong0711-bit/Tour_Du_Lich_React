export {};
const router = require("express").Router();
const Joi = require("joi");
const mongoose = require("mongoose");
const Partner = require("../../models/partner.model");
const Expense = require("../../models/tour-expense.model");
const Assignment = require("../../models/partner-assignment.model");
const Tour = require("../../models/tour.model");
const Departure = require("../../models/departure.model");
const finance = require("../../helpers/finance.helper");
const { contextDto } = require("../../src/helpers/dto");
const operations = require("../../helpers/operations.helper");

router.use((req, res, next) => {
  if(!req.permissions.includes("business-manage") && !req.permissions.includes("setting-manage")) {
    return res.status(403).json({ code: "error", message: "Bạn không có quyền quản lý kinh doanh." });
  }
  next();
});
const fail = (res, message, status = 400) => res.status(status).json({ code: "error", message });
const ok = (res, data = {}) => res.json({ code: "success", data });
const validId = id => typeof id === "string" && mongoose.isValidObjectId(id);
const text = (max, required = false) => {
  const schema = Joi.string().trim().max(max);
  return required ? schema.required() : schema.allow("").default("");
};
const partnerSchema = Joi.object({
  type: Joi.string().valid("supplier", "hotel", "vehicle", "guide").required(),
  accountId: Joi.string().hex().length(24).allow("").default(""),
  name: text(150, true),
  contactName: text(100),
  phone: text(30),
  email: Joi.string().email().max(254).allow("").default(""),
  address: text(300),
  notes: text(2000),
  status: Joi.string().valid("active", "inactive").required()
});
const expenseSchema = Joi.object({
  tourId: Joi.string().hex().length(24).required(),
  departureId: Joi.string().hex().length(24).allow("").default(""),
  partnerId: Joi.string().hex().length(24).allow("").default(""),
  title: text(150, true),
  planned: Joi.number().integer().min(0).max(1000000000000).required(),
  actual: Joi.number().integer().min(0).max(1000000000000).required(),
  incurredAt: Joi.date().iso().required(),
  notes: text(2000)
});

router.use("/payables", require("./payable.route"));

router.get("/list", async (req, res) => {
  const [partners, expenses, tours, departures, assignments] = await Promise.all([
    Partner.find({ deleted: false }).sort({ name: 1 }),
    Expense.find({ deleted: false }).sort({ incurredAt: -1 }).limit(1000),
    Tour.find({ deleted: false }).select("name").sort({ name: 1 }),
    Departure.find({}).select("tourId departureDate").sort({ departureDate: -1 }),
    Assignment.find({ deleted: false }).sort({ serviceDate: -1 })
  ]);
  ok(res, { ...contextDto(res.locals), partners, expenses, tours, departures, assignments });
});

router.post("/partners", async (req, res) => {
  const { error, value } = partnerSchema.validate(req.body);
  if(error) {
    return fail(res, "Thông tin đối tác không hợp lệ.");
  }
  const partner = await Partner.create(value);
  await operations.audit("partner.created", req.account.id, partner.id);
  ok(res, partner);
});

router.patch("/partners/:id", async (req, res) => {
  const { error, value } = partnerSchema.validate(req.body);
  if(error || !validId(req.params.id)) {
    return fail(res, "Thông tin đối tác không hợp lệ.");
  }
  const partner = await Partner.findOneAndUpdate({ _id: req.params.id, deleted: false }, value, { new: true });
  if(!partner) {
    return fail(res, "Không tìm thấy đối tác.", 404);
  }
  await operations.audit("partner.updated", req.account.id, partner.id);
  ok(res, partner);
});

router.delete("/partners/:id", async (req, res) => {
  if(!validId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  const outstanding = await require("../../models/partner-payable.model").exists({
    partnerId: req.params.id, $expr: { $lt: ["$paid", "$amount"] }
  });
  if(outstanding) return fail(res, "Đối tác còn công nợ chưa thanh toán.", 409);
  if(await Assignment.exists({ partnerId: req.params.id, deleted: false, status: { $ne: "cancelled" } })) {
    return fail(res, "Đối tác còn phân công dịch vụ. Hãy hủy phân công trước.", 409);
  }
  const partner = await Partner.findOneAndUpdate({ _id: req.params.id, deleted: false }, { deleted: true }, { new: true });
  if(!partner) {
    return fail(res, "Không tìm thấy đối tác.", 404);
  }
  await operations.audit("partner.deleted", req.account.id, partner.id);
  ok(res);
});

const validateExpense = async body => {
  const { error, value } = expenseSchema.validate(body);
  if(error || !await Tour.exists({ _id: value.tourId, deleted: false })) {
    throw new Error("Thông tin chi phí hoặc tour không hợp lệ.");
  }
  if(value.departureId && !await Departure.exists({ _id: value.departureId, tourId: value.tourId })) {
    throw new Error("Lịch khởi hành không thuộc tour.");
  }
  if(value.partnerId && !await Partner.exists({ _id: value.partnerId, deleted: false })) {
    throw new Error("Không tìm thấy đối tác.");
  }
  return value;
};

router.post("/expenses", async (req, res) => {
  try {
    const value = await validateExpense(req.body);
    const expense = await Expense.create(value);
    await operations.audit("expense.created", req.account.id, expense.id);
    ok(res, expense);
  } catch(error) {
    fail(res, error.message);
  }
});

router.patch("/expenses/:id", async (req, res) => {
  if(!validId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  try {
    const value = await validateExpense(req.body);
    const expense = await Expense.findOneAndUpdate({ _id: req.params.id, deleted: false }, value, { new: true });
    if(!expense) {
      return fail(res, "Không tìm thấy chi phí.", 404);
    }
    await operations.audit("expense.updated", req.account.id, expense.id);
    ok(res, expense);
  } catch(error) {
    fail(res, error.message);
  }
});

router.delete("/expenses/:id", async (req, res) => {
  if(!validId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  const expense = await Expense.findOneAndUpdate({ _id: req.params.id, deleted: false }, { deleted: true }, { new: true });
  if(!expense) {
    return fail(res, "Không tìm thấy chi phí.", 404);
  }
  await operations.audit("expense.deleted", req.account.id, expense.id);
  ok(res);
});

const assignmentSchema = Joi.object({
  tourId: Joi.string().hex().length(24).required(),
  departureId: Joi.string().hex().length(24).allow("").default(""),
  partnerId: Joi.string().hex().length(24).required(),
  service: text(150, true),
  serviceDate: Joi.date().iso().required(),
  status: Joi.string().valid("pending", "confirmed", "cancelled").required(),
  notes: text(2000)
});

const validateAssignment = async body => {
  const { error, value } = assignmentSchema.validate(body);
  if(error || !await Tour.exists({ _id: value.tourId, deleted: false }) ||
    !await Partner.exists({ _id: value.partnerId, deleted: false, status: "active" })) {
    throw new Error("Tour hoặc đối tác không hợp lệ.");
  }
  if(value.departureId && !await Departure.exists({ _id: value.departureId, tourId: value.tourId })) {
    throw new Error("Lịch khởi hành không thuộc tour.");
  }
  return value;
};

router.post("/assignments", async (req, res) => {
  try {
    const assignment = await Assignment.create(await validateAssignment(req.body));
    await operations.audit("assignment.created", req.account.id, assignment.id);
    ok(res, assignment);
  } catch(error) {
    fail(res, error.message);
  }
});

router.patch("/assignments/:id", async (req, res) => {
  if(!validId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  try {
    const value = await validateAssignment(req.body);
    const assignment = await Assignment.findOneAndUpdate(
      { _id: req.params.id, deleted: false }, value, { new: true }
    );
    if(!assignment) {
      return fail(res, "Không tìm thấy phân công.", 404);
    }
    await operations.audit("assignment.updated", req.account.id, assignment.id);
    ok(res, assignment);
  } catch(error) {
    fail(res, error.message);
  }
});

router.delete("/assignments/:id", async (req, res) => {
  if(!validId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  const assignment = await Assignment.findOneAndUpdate(
    { _id: req.params.id, deleted: false }, { deleted: true }, { new: true }
  );
  if(!assignment) {
    return fail(res, "Không tìm thấy phân công.", 404);
  }
  await operations.audit("assignment.deleted", req.account.id, assignment.id);
  ok(res);
});

// Công nợ khách hàng chỉ tính trên đơn còn hiệu lực.
router.get("/receivables", async (req, res) => {
  const page = Number(req.query.page || 1);
  const filter = String(req.query.filter || "all");
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000 ||
    !["all", "overdue"].includes(filter)) {
    return fail(res, "Bộ lọc công nợ không hợp lệ.");
  }
  const Order = require("../../models/order.model");
  const query: Record<string, unknown>[] = [
    { $match: { deleted: false, status: { $ne: "cancel" }, paymentStatus: "unpaid" } },
    { $addFields: {
      balance: { $max: [0, { $subtract: [{ $ifNull: ["$total", 0] }, { $ifNull: ["$paidAmount", 0] }] }] }
    } },
    { $match: { balance: { $gt: 0 } } }
  ];
  if(filter === "overdue") {
    query.push({ $match: { balanceDueAt: { $lt: new Date() } } });
  }
  const [result] = await Order.aggregate([
    ...query,
    { $facet: {
      items: [
        { $sort: { balanceDueAt: 1, createdAt: -1 } },
        { $skip: (page - 1) * 30 }, { $limit: 30 },
        { $project: { code: 1, fullName: 1, phone: 1, total: 1, paidAmount: 1, balance: 1, balanceDueAt: 1 } }
      ],
      summary: [{ $group: { _id: null, count: { $sum: 1 }, balance: { $sum: "$balance" } } }]
    } }
  ]);
  const summary = result?.summary?.[0] || { count: 0, balance: 0 };
  ok(res, {
    items: (result?.items || []).map(item => ({ ...item, id: String(item._id) })),
    count: summary.count, balance: summary.balance, page
  });
});

router.get("/report", async (req, res) => {
  const year = new Date().getUTCFullYear();
  const from = new Date(String(req.query.from || year + "-01-01") + "T00:00:00+07:00");
  const to = new Date(String(req.query.to || (year + 1) + "-01-01") + "T00:00:00+07:00");
  if(!Number.isFinite(+from) || !Number.isFinite(+to) || to <= from || +to - +from > 3660 * 86400000) {
    return fail(res, "Khoảng thời gian không hợp lệ.");
  }
  ok(res, await finance.report(from, to));
});

module.exports = router;
