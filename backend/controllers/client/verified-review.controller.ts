export {};
const Joi = require("joi");
const mongoose = require("mongoose");
const { defineHandler, fail } = require("../../helpers/controller.helper");
const Review = require("../../models/review.model");
const Order = require("../../models/order.model");
const Tour = require("../../models/tour.model");
const tourHelper = require("../../helpers/tour.helper");

const reviewInput = Joi.object({
  orderId: Joi.string().pattern(/^[a-f0-9]{24}$/i).required(),
  content: Joi.string().trim().min(3).max(2000).required(),
  rating: Joi.number().integer().min(1).max(5).required()
});

const changeInput = Joi.object({
  content: Joi.string().trim().min(3).max(2000).required(),
  rating: Joi.number().integer().min(1).max(5).required()
});

const publicReview = review => ({
  id: String(review._id),
  content: review.content,
  rating: review.rating,
  createdAt: review.createdAt,
  updatedAt: review.updatedAt,
  verifiedPurchase: true
});

const displayName = customer => String(customer.fullName || "").trim().slice(0, 80) ||
  "Khách hàng";

const findTour = async slug => Tour.findOne({ ...await tourHelper.visibleFilter(), slug });

module.exports.getEligibility = defineHandler(async (req, res) => {
  const tour = await findTour(req.params.slug);
  if(!tour) {
    return fail(res, "Không tìm thấy tour.", 404);
  }

  const orders = await Order.find({
    customerId: res.locals.customer.id,
    status: "done",
    paymentStatus: "paid",
    deleted: false,
    "items.tourId": String(tour.id)
  }).select("code items.tourId items.departureDate").sort({ createdAt: -1, _id: -1 }).limit(100);
  const reviews = await Review.find({
    targetType: "tour",
    targetId: String(tour.id),
    verifiedCustomerId: res.locals.customer.id,
    verifiedOrderId: { $in: orders.map(order => order._id) }
  }).select("+verifiedCustomerId");
  const reviewByOrder = new Map(reviews.map(review => [String(review.verifiedOrderId), review]));

  return res.json({
    code: "success",
    data: {
      authorName: displayName(res.locals.customer),
      orders: orders.map(order => {
        const tourItem = order.items.find(item => item.tourId === String(tour.id));
        const review = reviewByOrder.get(String(order._id));
        return {
          id: String(order._id),
          code: order.code,
          departureDate: tourItem?.departureDate || null,
          review: review ? publicReview(review) : null
        };
      })
    }
  });
});

module.exports.create = defineHandler(async (req, res) => {
  const { error, value } = reviewInput.validate(req.body, { convert: false });
  if(error) {
    return fail(res, "Vui lòng nhập nội dung và số sao từ 1 đến 5.");
  }
  const tour = await findTour(req.params.slug);
  if(!tour) {
    return fail(res, "Không tìm thấy tour.", 404);
  }
  const order = await Order.findOne({
    _id: value.orderId,
    customerId: res.locals.customer.id,
    status: "done",
    paymentStatus: "paid",
    deleted: false,
    "items.tourId": String(tour.id)
  }).select("_id");
  if(!order) {
    return fail(res, "Chỉ tài khoản sở hữu đơn tour đã hoàn thành và thanh toán đủ mới được đánh giá xác thực.", 403);
  }

  try {
    const review = await Review.create({
      targetType: "tour",
      targetId: String(tour.id),
      targetTitle: tour.name,
      categoryId: tour.category || "",
      authorName: displayName(res.locals.customer),
      content: value.content,
      rating: value.rating,
      verifiedOrderId: order._id,
      verifiedCustomerId: res.locals.customer.id
    });
    return res.status(201).json({ code: "success", data: { review: publicReview(review) } });
  } catch(error) {
    if((error as { code?: number }).code === 11000) {
      return fail(res, "Đơn hàng này đã có đánh giá cho tour.", 409);
    }
    throw error;
  }
});

module.exports.change = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, "Không tìm thấy đánh giá.", 404);
  }
  const review = await Review.findOne({
    _id: req.params.id,
    targetType: "tour",
    verifiedCustomerId: res.locals.customer.id,
    verifiedOrderId: { $type: "objectId" }
  }).select("+verifiedCustomerId");
  if(!review) {
    return fail(res, "Không tìm thấy đánh giá thuộc tài khoản này.", 404);
  }
  if(req.method === "DELETE") {
    await Review.deleteOne({ _id: review._id, verifiedCustomerId: res.locals.customer.id });
    return res.json({ code: "success" });
  }

  const { error, value } = changeInput.validate(req.body, { convert: false });
  if(error) {
    return fail(res, "Vui lòng nhập nội dung và số sao từ 1 đến 5.");
  }
  await Review.updateOne({ _id: review._id, verifiedCustomerId: res.locals.customer.id }, {
    $set: { content: value.content, rating: value.rating }
  });
  return res.json({ code: "success" });
});
