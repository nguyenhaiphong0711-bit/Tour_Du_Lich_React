export {};
const Joi = require("joi");
const mongoose = require("mongoose");
const { defineHandler, fail } = require("../../helpers/controller.helper");
const Review = require("../../models/review.model");
const ReviewCareCase = require("../../models/review-care-case.model");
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

// Tạo hoặc cập nhật hồ sơ chăm sóc nội bộ sau đánh giá xác thực.
const syncReviewCareCase = async ({ review, orderId, customerId, session }) => {
  const existingQuery = ReviewCareCase.findOne({ reviewId: review._id });
  if(session) existingQuery.session(session);
  const existing = await existingQuery;
  if(review.rating > 3 && !existing) {
    return null;
  }

  const now = new Date();
  const priorityForRating = rating => rating === 1 ? "urgent" : rating === 2 ? "high" : "low";
  const dueAtForRating = rating => rating === 1
    ? new Date(+now + 24 * 60 * 60 * 1000)
    : rating === 2 ? new Date(+now + 48 * 60 * 60 * 1000) : null;
  const snapshot = {
    reviewRating: review.rating,
    reviewContent: review.content,
    targetTitle: review.targetTitle,
    customerName: review.authorName
  };

  if(!existing) {
    const isCare = review.rating <= 2;
    const insertResult = await ReviewCareCase.updateOne({ reviewId: review._id }, {
      $set: snapshot,
      $setOnInsert: {
        orderId: String(orderId),
        customerId: String(customerId),
        triggerRating: review.rating,
        status: isCare ? "new" : "watch",
        priority: priorityForRating(review.rating),
        dueAt: dueAtForRating(review.rating),
        version: 0,
        history: [{
          action: isCare ? "created_from_low_review" : "added_to_watchlist",
          actor: "system",
          note: isCare
            ? "Tự động tạo từ đánh giá xác thực 1–2 sao."
            : "Đưa đánh giá xác thực 3 sao vào danh sách theo dõi.",
          at: now
        }]
      }
    }, { upsert: true, session });
    if(isCare && insertResult.upsertedCount) {
      const createdQuery = ReviewCareCase.findOne({ reviewId: review._id });
      if(session) createdQuery.session(session);
      return createdQuery;
    }
    return null;
  }

  const set: Record<string, unknown> = { ...snapshot };
  let action = "review_updated";
  let note = `Khách cập nhật đánh giá lên ${review.rating} sao.`;
  let notifyManagers = false;
  const becomesCare = review.rating <= 2 && ["watch", "resolved", "closed"].includes(existing.status);
  if(becomesCare) {
    set.status = "new";
    set.triggerRating = review.rating;
    set.priority = priorityForRating(review.rating);
    set.dueAt = dueAtForRating(review.rating);
    set.resolution = "";
    action = existing.status === "watch" ? "watch_escalated_to_care" : "care_reopened_from_review";
    note = `Đánh giá được cập nhật xuống ${review.rating} sao; hồ sơ được đưa lại vào xử lý.`;
    notifyManagers = true;
  } else if(existing.status === "watch" && review.rating > 3) {
    set.status = "closed";
    set.dueAt = null;
    set.resolution = "Khách cập nhật đánh giá lên 4–5 sao; kết thúc theo dõi tự động.";
    action = "watch_closed_after_rating_change";
    note = "Khách cập nhật đánh giá lên 4–5 sao; kết thúc theo dõi tự động.";
  } else if(review.rating <= 2 && existing.status === "new") {
    set.triggerRating = review.rating;
    const priorityOrder = { low: 1, normal: 2, high: 3, urgent: 4 };
    const nextPriority = priorityForRating(review.rating);
    if(priorityOrder[nextPriority] > priorityOrder[existing.priority]) {
      set.priority = nextPriority;
    }
    const nextDueAt = dueAtForRating(review.rating);
    if(!existing.dueAt || +nextDueAt < +existing.dueAt) {
      set.dueAt = nextDueAt;
    }
  }

  const updatedQuery = ReviewCareCase.findOneAndUpdate({
    reviewId: review._id,
    version: existing.version || 0
  }, {
    $set: set,
    $inc: { version: 1 },
    $push: { history: { action, actor: "system", note, at: now } }
  }, { new: true, session });
  const updated = await updatedQuery;
  if(!updated) {
    throw new Error("Hồ sơ chăm sóc vừa được cập nhật. Vui lòng thử lại.");
  }
  return notifyManagers ? updated : null;
};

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

  const session = await mongoose.startSession();
  try {
    let review;
    let careNotice;
    await session.withTransaction(async () => {
      const createdReviews = await Review.create([{
        targetType: "tour",
        targetId: String(tour.id),
        targetTitle: tour.name,
        categoryId: tour.category || "",
        authorName: displayName(res.locals.customer),
        content: value.content,
        rating: value.rating,
        verifiedOrderId: order._id,
        verifiedCustomerId: res.locals.customer.id
      }], { session });
      review = createdReviews[0];
      careNotice = await syncReviewCareCase({ review, orderId: order._id, customerId: res.locals.customer.id, session });
    });
    if(careNotice) {
      await require("../../helpers/operations.helper").publishReviewCare(req.app, careNotice);
    }
    return res.status(201).json({ code: "success", data: { review: publicReview(review) } });
  } catch(error) {
    if((error as { code?: number }).code === 11000) {
      return fail(res, "Đơn hàng này đã có đánh giá cho tour.", 409);
    }
    throw error;
  } finally {
    await session.endSession();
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
  const session = await mongoose.startSession();
  let careNotice;
  try {
    await session.withTransaction(async () => {
      const updatedReview = await Review.findOneAndUpdate({
        _id: review._id,
        verifiedCustomerId: res.locals.customer.id
      }, {
        $set: { content: value.content, rating: value.rating }
      }, { new: true, session }).select("+verifiedCustomerId");
      if(!updatedReview) {
        throw new Error("Đánh giá đã bị xóa. Vui lòng tải lại trang.");
      }
      careNotice = await syncReviewCareCase({
        review: updatedReview,
        orderId: updatedReview.verifiedOrderId,
        customerId: res.locals.customer.id,
        session
      });
    });
  } finally {
    await session.endSession();
  }
  if(careNotice) {
    await require("../../helpers/operations.helper").publishReviewCare(req.app, careNotice);
  }
  return res.json({ code: "success" });
});
