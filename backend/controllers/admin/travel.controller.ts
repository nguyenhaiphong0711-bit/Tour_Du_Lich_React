export {};
const { defineHandler, fail, ok } = require("../../helpers/controller.helper");

const mongoose = require("mongoose");
const Joi = require("joi");
const Request = require("../../models/travel-request.model");
const Order = require("../../models/order.model");
const Tour = require("../../models/tour.model");
const { Refund } = require("../../models/operations.model");
const booking = require("../../helpers/booking.helper");
const departure = require("../../helpers/departure.helper");
const category = require("../../helpers/category.helper");
const notice = require("../../helpers/travel-notice.helper");
const operations = require("../../helpers/operations.helper");
const refundPolicy = require("../../helpers/refund-policy.helper");

module.exports.middleware1 = defineHandler((req, res, next) => {
  if(!["operations-manage", "setting-manage"].some(permission => req.permissions.includes(permission))) {
    return fail(res, "Không có quyền điều hành yêu cầu.", 403);
  }
  next();
});

module.exports.getList = defineHandler(async (req, res) => {
  const { contextDto } = require("../../src/helpers/dto");
  const [requests, tours, departures, installments, refunds] = await Promise.all([
    Request.find({}).sort({ createdAt: -1 }).limit(200),
    Tour.find({ deleted: false }).select("name locations managedDepartures").sort({ name: 1 }),
    require("../../models/departure.model").find({ status: "active" }).sort({ departureDate: 1 }),
    Order.find({
      paymentMethod: { $in: ["money", "bank"] },
      status: "initial",
      paymentStatus: "unpaid",
      deleted: false,
      $expr: { $lt: [{ $ifNull: ["$paidAmount", 0] }, "$total"] }
    }).select("code fullName total paidAmount balanceDueAt paymentPlan paymentMethod")
      .sort({ createdAt: -1 }).limit(200),
    Refund.find({}).sort({ updatedAt: -1 }).limit(200)
  ]);
  const refundOrders = await Order.find({ _id: { $in: refunds.map(refund => refund.orderId) } }).select("code");
  const orderCodes = new Map(refundOrders.map(order => [String(order.id), order.code]));
  const refundRows = refunds.map(refund => ({ ...refund.toObject(), id: String(refund.id), orderCode: orderCodes.get(String(refund.orderId)) || "" }));
  ok(res, { ...contextDto(res.locals), requests, tours, departures, installments, refunds: refundRows });
});

module.exports.postInstallmentsById = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "ID không hợp lệ.");
  const { error, value } = Joi.object({
    amount: Joi.number().integer().min(1).max(Number.MAX_SAFE_INTEGER).required(),
    reference: Joi.string().alphanum().min(4).max(40).required()
  }).validate(req.body);
  if(error) return fail(res, "Khoản thu hoặc mã chứng từ không hợp lệ.");
  const Payment = require("../../models/payment.model");
  const reference = "MANUAL-" + value.reference;
  try {
    const order = await Order.findOne({ _id: req.params.id, deleted: false, status: "initial",
      paymentStatus: "unpaid", paymentMethod: { $in: ["money", "bank"] } });
    const existing = await Payment.findOne({ reference });
    if(existing && (String(existing.orderId) !== req.params.id || existing.amount !== value.amount)) {
      return fail(res, "Mã chứng từ đã được sử dụng.", 409);
    }
    if(existing?.status === "paid") return ok(res);
    if(!order) return fail(res, "Đơn không nhận khoản thu.", 409);
    const remaining = order.total - (order.paidAmount || 0);
    if(value.amount > remaining || (!order.paidAmount && order.paymentPlan === "deposit" &&
      value.amount < Math.ceil(order.total * 0.3))) {
      return fail(res, "Khoản đầu tối thiểu 30%, tổng thu không vượt giá trị đơn.");
    }
    if(order.paymentPlan !== "deposit" && value.amount !== remaining) {
      return fail(res, "Đơn thanh toán đủ cần ghi nhận đúng số tiền còn phải thu.");
    }
    await Payment.findOneAndUpdate({ reference }, { $setOnInsert: {
      orderId: order.id, provider: "manual", amount: value.amount
    } }, { upsert: true });
    const result = await require("../../helpers/payment.helper").settle("manual", reference, value.amount, true, reference);
    if(result.code !== "00" && result.code !== "02") return fail(res, result.message, 409);
    await operations.audit("installment.recorded", req.account.id, order.id, reference);
    ok(res);
  } catch(error) {
    fail(res, error.message, 409);
  }
});

module.exports.postByIdDecision = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  const { error, value } = Joi.object({
    action: Joi.string().valid("approve", "reject", "quote").required(),
    note: Joi.string().trim().max(1000).allow("").default(""),
    itinerary: Joi.string().trim().max(10000).allow("").default(""),
    amount: Joi.number().integer().min(1).max(1000000000).optional(),
    tourId: Joi.string().hex().length(24).optional(),
    departureId: Joi.string().hex().length(24).allow("").optional()
  }).validate(req.body);
  if(error) {
    return fail(res, "Quyết định không hợp lệ.");
  }
  try {
    await mongoose.connection.transaction(async session => {
      const request = await Request.findOne({ _id: req.params.id, status: "pending" }).session(session);
      if(!request) {
        throw new Error("Yêu cầu đã được xử lý.");
      }
      if(value.action === "reject") {
        request.status = "rejected";
      } else if(request.kind === "quote" && value.action === "quote") {
        if(!value.tourId) throw new Error("Chọn tour để báo giá.");
        const tour = await Tour.findOne({ _id: value.tourId, deleted: false, status: "active" }).session(session);
        if(!tour || !tour.locations?.length || !value.amount || (tour.managedDepartures && !value.departureId)) {
          throw new Error("Chọn tour, lịch và giá báo theo người.");
        }
        const item = { tourId: tour.id, departureId: value.departureId || undefined, locationFrom: tour.locations[0] };
        const available = await departure.available(item, {
          deleted: false, status: "active", category: { $in: await category.visibleIds() }
        }, session);
        if(!available || available.stockAdult < request.guests) {
          throw new Error("Lịch không đủ chỗ.");
        }
        request.tourId = tour.id;
        request.departureId = value.departureId || "";
        request.locationFrom = tour.locations[0];
        request.amount = value.amount;
        request.itinerary = value.itinerary;
        request.status = "quoted";
      } else if(request.kind !== "quote" && value.action === "approve") {
        const order = await Order.findOne({
          _id: request.orderId, customerId: request.customerId, deleted: false, status: "initial"
        }).session(session);
        if(!order) {
          throw new Error("Đơn không còn được điều chỉnh.");
        }
        const first = Math.min(...order.items.map(item => +new Date(item.departureDate)));
        if(!Number.isFinite(first) || first - Date.now() < 86400000) {
          throw new Error("Đơn đã quá hạn điều chỉnh.");
        }
        if(request.kind === "cancel") {
          const assessment = refundPolicy.assess(order);
          const paid = assessment.capturedAmount;
          const refund = assessment.refundAmount;
          await booking.release(order, session);
          order.status = "cancel";
          order.paymentReview = paid > 0;
          if(paid > 0) {
            order.paymentReviewResolvedAt = undefined;
            order.paymentReviewResolvedBy = undefined;
            order.paymentReviewResolution = undefined;
            order.paymentReviewNote = "";
          }
          await order.save({ session });
          if(refund > 0) {
            await Refund.create([{ orderId: order.id, amount: refund, reason: request.reason, note: value.note, updatedBy: req.account.id }], { session });
          }
          request.amount = refund;
          await operations.notify(order, "cancelled", session);
        } else {
          const item = order.items[request.itemIndex];
          if(!item || !item.departureId || item.departureId === request.departureId) {
            throw new Error("Chọn lịch khác cho tour có lịch quản lý.");
          }
          const next = await departure.reserve({
            ...item.toObject(), departureId: request.departureId
          }, { deleted: false, status: "active", category: { $in: await category.visibleIds() } }, session);
          if(!next) {
            throw new Error("Lịch mới không còn đủ chỗ.");
          }
          const Ticket = require("../../models/travel-ticket.model");
          const ticket = await Ticket.findOne({ orderId: order.id, itemIndex: request.itemIndex }).session(session);
          if(ticket?.checkedAt) throw new Error("Vé đã check-in không thể đổi lịch.");
          await Ticket.deleteOne({ orderId: order.id, itemIndex: request.itemIndex }, { session });
          const old = { items: [item], stockReleased: false };
          await booking.release(old, session);
          item.departureId = request.departureId;
          item.departureDate = next.departureDate;
          item.priceNewAdult = next.priceNewAdult;
          item.priceNewChildren = next.priceNewChildren;
          item.priceNewBaby = next.priceNewBaby;
          const subtotal = order.items.reduce((sum, row) => sum +
            row.quantityAdult * row.priceNewAdult + row.quantityChildren * row.priceNewChildren +
            row.quantityBaby * row.priceNewBaby, 0);
          const total = subtotal - Math.min(order.discount || 0, subtotal);
          if((order.paymentStatus === "paid" || order.paidAmount > 0) && total !== order.total) {
            throw new Error("Đơn đã trả tiền chỉ đổi được lịch cùng giá. Liên hệ điều hành để đối soát chênh lệch.");
          }
          request.amount = total - order.total;
          order.subTotal = subtotal;
          order.total = total;
          if(order.paymentPlan === "deposit") {
            const firstDate = Math.min(...order.items.map(row => +new Date(row.departureDate)));
            if(order.paymentStatus !== "paid" && firstDate - Date.now() < 3 * 86400000) {
              throw new Error("Lịch mới quá gần hạn thanh toán phần còn lại.");
            }
            order.balanceDueAt = new Date(firstDate - 3 * 86400000);
          }
          order.discount = Math.min(order.discount || 0, subtotal);
          await order.save({ session });
        }
        request.status = "approved";
      } else {
        throw new Error("Thao tác không phù hợp loại yêu cầu.");
      }
      request.note = value.note;
      request.updatedBy = req.account.id;
      await request.save({ session });
      await notice.create(request.customerId, "request:" + request.id + ":" + request.status,
        "Cập nhật yêu cầu du lịch", "Trạng thái: " + request.status + (value.note ? " · " + value.note : ""), session);
      await operations.audit("travel." + request.status, req.account.id, request.id, "", session);
    });
    ok(res);
  } catch(error) {
    fail(res, error.message, 409);
  }
});

