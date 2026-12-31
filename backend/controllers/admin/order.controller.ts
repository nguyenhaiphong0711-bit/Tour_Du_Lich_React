export {};
const responseHelper = require("../../helpers/response.helper");
const mongoose = require("mongoose");
const Joi = require("joi");
const bookingHelper = require("../../helpers/booking.helper");
const refundPolicy = require("../../helpers/refund-policy.helper");
const {
  pick,
  pagination,
  escapeRegex
} = require("../../helpers/data.helper");
const Order = require("../../models/order.model");
const City = require("../../models/city.model");
const {
  paymentMethodList,
  paymentStatusList,
  statusList
} = require("../../config/variable.config");
const moment = require("moment");
const crypto = require("crypto");
const Payment = require("../../models/payment.model");

module.exports.list = async (req: TourRequest, res: TourResponse, phoneOnly = false) => {
  const find: Record<string, any> = {
    deleted: false
  };
  if(phoneOnly === true) {
    find.source = "phone";
  }
  if(["initial", "done", "cancel"].includes(req.query.status)) {
    find.status = req.query.status;
  }
  if(["paid", "unpaid"].includes(req.query.paymentStatus)) {
    find.paymentStatus = req.query.paymentStatus;
  }
  if(["money", "bank", "vnpay", "zalopay", "momo"].includes(req.query.paymentMethod)) {
    find.paymentMethod = req.query.paymentMethod;
  }
  if(req.query.paymentReview === "true") {
    find.$and = [{
      $or: [
        { paymentReview: true },
        { status: "cancel", paymentReviewResolvedAt: { $exists: false }, $or: [{ paymentStatus: "paid" }, { paidAmount: { $gt: 0 } }] }
      ]
    }];
  }
  const dateFilter: Record<string, Date> = {};
  if(moment(req.query.startDate, "YYYY-MM-DD", true).isValid()) {
    dateFilter.$gte = moment(req.query.startDate).startOf("day").toDate();
  }
  if(moment(req.query.endDate, "YYYY-MM-DD", true).isValid()) {
    dateFilter.$lte = moment(req.query.endDate).endOf("day").toDate();
  }
  if(Object.keys(dateFilter).length) {
    find.createdAt = dateFilter;
  }
  if(req.query.keyword) {
    find.$and = [...(find.$and || []), { $or: ["code", "fullName", "phone"].map(field => ({
      [field]: new RegExp(escapeRegex(String(req.query.keyword)
        .slice(0, 100)), "i")
    })) }];
  }
  const pageInfo = await pagination(Order, find, req.query);
  const orderList = await Order.find(find)
    .sort({
      createdAt: -1,
      _id: -1
    })
    .skip(pageInfo.skip)
    .limit(pageInfo.limit);

  for(const orderDetail of orderList) {
    orderDetail.paymentMethodName = paymentMethodList.find(item => item.value == orderDetail
        .paymentMethod)
      ?.label || "Chưa xác định";
    orderDetail.paymentStatusName = paymentStatusList.find(item => item.value == orderDetail
        .paymentStatus)
      ?.label || "Chưa xác định";
    orderDetail.statusInfo = statusList.find(item => item.value == orderDetail.status) || {
      label: "Chưa xác định",
      color: "orange"
    };
    orderDetail.createdAtTime = moment(orderDetail.createdAt)
      .format("HH:mm");
    orderDetail.createdAtDate = moment(orderDetail.createdAt)
      .format("DD/MM/YYYY");
  }

  responseHelper.page(req, res, "admin/pages/order-list", {
    pageTitle: phoneOnly === true ? "Đặt tour qua tổng đài" : "Quản lý đơn hàng",
    pagination: pageInfo,
    listCount: orderList.length,
    orderList: orderList
  });
}

module.exports.edit = async (req: TourRequest, res: TourResponse) => {
  try {
    const id = req.params.id;

    const orderDetail = await Order.findOne({
      _id: id,
      deleted: false
    })

    if(!orderDetail) {
      responseHelper.redirect(req, res, `/${pathAdmin}/order/list`);
      return;
    }

    orderDetail.createdAtFormat = moment(orderDetail.createdAt)
      .format("YYYY-MM-DDTHH:mm");

    for(const item of orderDetail.items) {
      item.departureDateFormat = moment(item.departureDate)
        .format("DD/MM/YYYY");
      const city = !item.cityName && mongoose.isValidObjectId(item.locationFrom) ? await City
        .findById(item.locationFrom) : null;
      item.cityName = item.cityName || city?.name || "Chưa xác định";
    }

    responseHelper.page(req, res, "admin/pages/order-edit", {
      pageTitle: `Đơn hàng: ${orderDetail.code}`,
      payments: await require("../../models/payment.model")
        .find({
          orderId: id
        })
        .sort({
          createdAt: -1
        }),
      orderDetail: orderDetail,
      paymentMethodList: paymentMethodList,
      paymentStatusList: paymentStatusList,
      statusList: statusList
    });
  } catch (error) {
    responseHelper.redirect(req, res, `/${pathAdmin}/order/list`);
  }
}

module.exports.editPatch = async (req: TourRequest, res: TourResponse) => {
  try {
    const data = pick(req.body, ["fullName", "phone", "note", "paymentMethod", "paymentStatus",
      "status"
    ]);
    const {
      error
    } = Joi.object({
        fullName: Joi.string()
          .trim()
          .min(2)
          .max(80)
          .required(),
        phone: Joi.string()
          .pattern(/^0[0-9]{9}$/)
          .required(),
        note: Joi.string()
          .max(2000)
          .allow(""),
        paymentMethod: Joi.string()
          .valid("money", "bank", "vnpay", "zalopay", "momo")
          .required(),
        paymentStatus: Joi.string()
          .valid("paid", "unpaid")
          .required(),
        status: Joi.string()
          .valid("initial", "done", "cancel")
          .required()
      })
      .validate(data);
    if(error) {
      throw new Error("Thông tin đơn hàng không hợp lệ.");
    }
    const paidOrder = await mongoose.connection.transaction(async session => {
      const order = await Order.findOne({
          _id: req.params.id,
          deleted: false
        })
        .session(session);
      if(!order) {
        throw new Error("Đơn hàng không tồn tại.");
      }
      if(order.status === "cancel" && data.status !== "cancel") {
        throw new Error(
          "Đơn đã hủy không thể mở lại. Vui lòng tạo đơn mới để kiểm tra chỗ.");
      }
      if(["vnpay", "zalopay"].includes(order.paymentMethod) && (data.paymentMethod !==
          order.paymentMethod || data.paymentStatus !== order.paymentStatus)) {
        throw new Error("Thanh toán trực tuyến được cập nhật qua cổng thanh toán.");
      }
      if(data.paymentMethod !== order.paymentMethod) {
        throw new Error("Không đổi phương thức thanh toán của đơn đã tạo.");
      }
      if(order.paymentStatus === "paid" && data.paymentStatus !== "paid") {
        throw new Error("Đơn đã thanh toán cần được đối soát hoàn tiền riêng.");
      }
      if(data.status === "done" && data.paymentStatus !== "paid") {
        throw new Error("Cần xác nhận thanh toán trước khi hoàn thành.");
      }
      if(data.status === "cancel" && order.status !== "cancel") {
        await bookingHelper.release(order, session);
        await require("../../helpers/coupon.helper").release(order, session);
        const assessment = refundPolicy.assess(order);
        if(assessment.refundAmount > 0) {
          const { Refund } = require("../../models/operations.model");
          const existingRefund = await Refund.findOne({ orderId: order.id }).session(session);
          if(!existingRefund) {
            await Refund.create([{
              orderId: order.id,
              amount: assessment.refundAmount,
              reason: "Hủy đơn do điều hành",
              updatedBy: req.account.id
            }], { session });
          }
        }
      }
      if(data.status === "cancel" && (order.status !== "cancel" || data.paymentStatus !== order.paymentStatus) &&
        (data.paymentStatus === "paid" || order.paymentStatus === "paid" || (order.paidAmount || 0) > 0)) {
        order.paymentReview = true;
        order.paymentReviewResolvedAt = undefined;
        order.paymentReviewResolvedBy = undefined;
        order.paymentReviewResolution = undefined;
        order.paymentReviewNote = "";
      }
      const newlyPaid = order.paymentStatus !== "paid" && data.paymentStatus === "paid";
      if(newlyPaid && order.paymentPlan === "deposit") {
        throw new Error("Ghi nhận từng khoản cọc tại trang yêu cầu và báo giá.");
      }
      const orderChanges = { ...data };
      if(newlyPaid) {
        const amount = order.total - (order.paidAmount || 0);
        const reference = `MANUAL-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
        await Payment.create([{
          reference,
          orderId: order.id,
          provider: "manual",
          amount,
          status: "pending"
        }], { session });
        const settled = await require("../../helpers/payment.helper").settleInSession(
          session,
          "manual",
          reference,
          amount,
          true,
          `admin:${req.account.id}`
        );
        if(settled.code !== "00") {
          throw new Error("Không thể ghi nhận giao dịch thanh toán.");
        }
        delete orderChanges.paymentStatus;
      }
      Object.assign(order, orderChanges, {
        updatedBy: req.account.id
      });
      await order.save({ session });
      const loyalty = require("../../helpers/loyalty.helper");
      if(order.status === "cancel") {
        await loyalty.release(order.id, session);
        await require("../../helpers/coupon.helper").release(order, session);
        if(order.customerId) await loyalty.syncTier(order.customerId, session, "order_cancelled");
      } else if(order.paymentStatus === "paid") {
        await loyalty.commit(order.id, session);
        await require("../../helpers/coupon.helper").commit(order, session);
        if(order.status === "done") await loyalty.snapshotCompletedOrder(order, session);
      }
      const operations = require("../../helpers/operations.helper");
      await operations.audit("order.updated", req.account.id, order.id, data.status, session);
      if(data.status === "cancel") {
        await operations.notify(order, "cancelled", session);
      } else if(newlyPaid) {
        return order;
      }
    });
    if(paidOrder) await require("../../helpers/operations.helper").publish(req.app, "paid", paidOrder);
    res.json({
      code: "success",
      message: "Cập nhật đơn hàng thành công!"
    });
  } catch (error) {
    res.status(400)
      .json({
        code: "error",
        message: error.message
      });
  }
};
