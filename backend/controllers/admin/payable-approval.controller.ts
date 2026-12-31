export {};
const Joi = require("joi");
const mongoose = require("mongoose");
const { defineHandler, fail, ok } = require("../../helpers/controller.helper");
const AccountAdmin = require("../../models/account-admin.model");
const Partner = require("../../models/partner.model");
const Payable = require("../../models/partner-payable.model");
const Tour = require("../../models/tour.model");
const { contextDto } = require("../../src/helpers/dto");
const operations = require("../../helpers/operations.helper");

const financePermissions = ["finance-reconcile", "setting-manage"];
const canApprove = req => financePermissions.some(permission => req.permissions.includes(permission));
const validIds = (payableId, requestId) =>
  mongoose.isValidObjectId(payableId) && mongoose.isValidObjectId(requestId);
const statusValues = ["pending", "approved", "rejected", "all"];

module.exports.financePermission = defineHandler((req, res, next) => {
  if(!canApprove(req)) {
    return fail(res, "Bạn không có quyền duyệt khoản chi nhà cung cấp.", 403);
  }
  next();
});

module.exports.getList = defineHandler(async (req, res) => {
  const status = String(req.query.status || "pending");
  if(!statusValues.includes(status)) return fail(res, "Bộ lọc đề nghị chi không hợp lệ.");

  const [result] = await Payable.aggregate([
    { $unwind: "$paymentRequests" },
    { $facet: {
      counts: [{ $group: { _id: "$paymentRequests.status", count: { $sum: 1 } } }],
      items: [
        ...(status === "all" ? [] : [{ $match: { "paymentRequests.status": status } }]),
        { $sort: { "paymentRequests.requestedAt": -1, _id: -1 } },
        { $limit: 500 },
        { $project: {
          payableId: "$_id",
          payableReference: "$reference",
          partnerId: 1,
          tourId: 1,
          payableAmount: "$amount",
          paid: { $ifNull: ["$paid", 0] },
          dueAt: 1,
          sourceExpenseTitle: 1,
          request: "$paymentRequests"
        } }
      ]
    } }
  ]);
  const rows = result?.items || [];
  const partnerIds = [...new Set(rows.map(item => String(item.partnerId)))];
  const tourIds = [...new Set(rows.map(item => String(item.tourId)))];
  const accountIds = [...new Set(rows.flatMap(item => [
    String(item.request.requestedBy || ""),
    String(item.request.decidedBy || "")
  ]).filter(Boolean))];
  const [partners, tours, accounts] = await Promise.all([
    Partner.find({ _id: { $in: partnerIds } }).select("name").lean(),
    Tour.find({ _id: { $in: tourIds } }).select("name").lean(),
    AccountAdmin.find({ _id: { $in: accountIds } }).select("fullName").lean()
  ]);
  const partnerNames = new Map(partners.map(item => [String(item._id), item.name]));
  const tourNames = new Map(tours.map(item => [String(item._id), item.name]));
  const accountNames = new Map(accounts.map(item => [String(item._id), item.fullName]));
  const counts = (result?.counts || []).reduce((total, item) => {
    total[item._id] = item.count;
    return total;
  }, { pending: 0, approved: 0, rejected: 0 });

  ok(res, {
    ...contextDto({ account: req.account, permissions: req.permissions }),
    status,
    counts,
    requests: rows.map(item => ({
      id: String(item.request._id),
      payableId: String(item.payableId),
      payableReference: item.payableReference,
      partnerName: partnerNames.get(String(item.partnerId)) || "Đối tác đã xóa",
      tourName: tourNames.get(String(item.tourId)) || "Tour đã xóa",
      sourceExpenseTitle: item.sourceExpenseTitle || "",
      payableAmount: item.payableAmount,
      paid: item.paid,
      balance: Math.max(0, item.payableAmount - item.paid),
      dueAt: item.dueAt,
      reference: item.request.reference,
      amount: item.request.amount,
      note: item.request.note,
      status: item.request.status,
      requestedBy: accountNames.get(String(item.request.requestedBy)) || "Nhân viên đã ngừng hoạt động",
      requestedAt: item.request.requestedAt,
      decidedBy: accountNames.get(String(item.request.decidedBy)) || "",
      decidedAt: item.request.decidedAt || null,
      decisionNote: item.request.decisionNote || ""
    }))
  });
});

module.exports.approve = defineHandler(async (req, res) => {
  const { payableId, requestId } = req.params;
  if(!validIds(payableId, requestId)) return fail(res, "ID đề nghị chi không hợp lệ.");
  const { error, value } = Joi.object({
    note: Joi.string().trim().max(1000).allow("").default("")
  }).validate(req.body || {});
  if(error) return fail(res, "Ghi chú duyệt không hợp lệ.");

  try {
    const result = await mongoose.connection.transaction(async session => {
      const payable = await Payable.findById(payableId).session(session);
      if(!payable) throw Object.assign(new Error("Không tìm thấy khoản công nợ."), { status: 404 });
      const paymentRequest = payable.paymentRequests.id(requestId);
      if(!paymentRequest) throw Object.assign(new Error("Không tìm thấy đề nghị chi."), { status: 404 });
      if(paymentRequest.status === "approved") {
        const payment = payable.payments.find(item => item.reference === paymentRequest.reference);
        if(!payment) throw Object.assign(new Error("Đề nghị đã duyệt nhưng thiếu bản ghi thanh toán."), { status: 409 });
        return { idempotent: true, payable, paymentRequest };
      }
      if(paymentRequest.status !== "pending") {
        throw Object.assign(new Error("Đề nghị đã bị từ chối và không thể duyệt lại."), { status: 409 });
      }
      const balance = Math.max(0, payable.amount - payable.paid);
      if(paymentRequest.amount > balance) {
        throw Object.assign(new Error("Số dư hiện tại không đủ để duyệt đề nghị."), { status: 409 });
      }

      const decidedAt = new Date();
      paymentRequest.status = "approved";
      paymentRequest.decidedBy = String(req.account.id);
      paymentRequest.decidedAt = decidedAt;
      paymentRequest.decisionNote = value.note;
      payable.paid += paymentRequest.amount;
      payable.payments.push({
        reference: paymentRequest.reference,
        amount: paymentRequest.amount,
        actor: String(req.account.id),
        at: decidedAt
      });
      await payable.save({ session });
      await operations.audit("payable.payment-approved", req.account.id, payable.id, paymentRequest.reference, session);
      return { idempotent: false, payable, paymentRequest };
    });
    return res.json({
      code: "success",
      data: {
        id: String(result.paymentRequest._id),
        status: result.paymentRequest.status,
        paid: result.payable.paid,
        balance: Math.max(0, result.payable.amount - result.payable.paid),
        idempotent: result.idempotent
      }
    });
  } catch(error) {
    return fail(res, error.message || "Không duyệt được đề nghị chi.", error.status || 409);
  }
});

module.exports.reject = defineHandler(async (req, res) => {
  const { payableId, requestId } = req.params;
  if(!validIds(payableId, requestId)) return fail(res, "ID đề nghị chi không hợp lệ.");
  const { error, value } = Joi.object({
    note: Joi.string().trim().min(3).max(1000).required()
  }).validate(req.body || {});
  if(error) return fail(res, "Nhập lý do từ chối tối thiểu 3 ký tự.");

  try {
    const result = await mongoose.connection.transaction(async session => {
      const payable = await Payable.findById(payableId).session(session);
      if(!payable) throw Object.assign(new Error("Không tìm thấy khoản công nợ."), { status: 404 });
      const paymentRequest = payable.paymentRequests.id(requestId);
      if(!paymentRequest) throw Object.assign(new Error("Không tìm thấy đề nghị chi."), { status: 404 });
      if(paymentRequest.status === "rejected") return { paymentRequest, idempotent: true };
      if(paymentRequest.status !== "pending") {
        throw Object.assign(new Error("Đề nghị đã được duyệt và không thể từ chối."), { status: 409 });
      }

      paymentRequest.status = "rejected";
      paymentRequest.decidedBy = String(req.account.id);
      paymentRequest.decidedAt = new Date();
      paymentRequest.decisionNote = value.note;
      await payable.save({ session });
      await operations.audit("payable.payment-rejected", req.account.id, payable.id, paymentRequest.reference, session);
      return { paymentRequest, idempotent: false };
    });
    return res.json({
      code: "success",
      data: {
        id: String(result.paymentRequest._id),
        status: result.paymentRequest.status,
        idempotent: result.idempotent
      }
    });
  } catch(error) {
    return fail(res, error.message || "Không từ chối được đề nghị chi.", error.status || 409);
  }
});
