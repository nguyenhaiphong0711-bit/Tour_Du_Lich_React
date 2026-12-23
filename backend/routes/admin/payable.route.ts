export {};
const router = require("express").Router();
const Joi = require("joi");
const mongoose = require("mongoose");
const Payable = require("../../models/partner-payable.model");
const Partner = require("../../models/partner.model");
const Tour = require("../../models/tour.model");
const operations = require("../../helpers/operations.helper");
const fail = (res, message, status = 400) => res.status(status).json({ code: "error", message });

router.get("/", async (req, res) => {
  const page = Number(req.query.page || 1);
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000) return fail(res, "Trang không hợp lệ.");
  const [items, total] = await Promise.all([
    Payable.find({}).sort({ dueAt: 1 }).skip((page - 1) * 30).limit(30),
    Payable.countDocuments()
  ]);
  res.json({ code: "success", data: { items, total } });
});

router.post("/", async (req, res) => {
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

router.post("/:id/payments", async (req, res) => {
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

module.exports = router;
