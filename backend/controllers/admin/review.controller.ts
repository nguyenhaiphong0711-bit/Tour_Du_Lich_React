export {};
const mongoose = require("mongoose");
const Review = require("../../models/review.model");
const Tour = require("../../models/tour.model");
const Category = require("../../models/category.model");
const Article = require("../../models/article.model");
const Order = require("../../models/order.model");
const Customer = require("../../models/customer-account.model");
const { Mail } = require("../../models/operations.model");
const moment = require("moment");
const { escapeRegex } = require("../../helpers/data.helper");
const { contextDto } = require("../../src/helpers/dto");

const invitationKeyPattern = /^review-followup:[a-f0-9]{24}:[a-f0-9]{24}$/i;

const invitationIds = key => {
  const parts = String(key || "").split(":");
  return {
    orderId: parts[1] || "",
    tourId: parts[2] || ""
  };
};

const escapeHtml = value => String(value || "").replace(/[&<>"']/g, char => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[char]));

const retryBlockReason = ({ order, item, customer, tourIsVisible, reviewExists }) => {
  if(!order || order.deleted) return "Đơn không còn khả dụng.";
  if(order.status !== "done") return "Đơn chưa hoàn thành.";
  if(order.paymentStatus !== "paid") return "Đơn chưa thanh toán đủ.";
  if(!item) return "Tour không còn nằm trong đơn.";
  if(!customer || !customer.reviewOptIn) return "Khách đã tắt nhận thư mời đánh giá.";
  if(!customer.email) return "Tài khoản khách chưa có email.";
  if(!tourIsVisible) return "Tour không còn hiển thị.";
  if(reviewExists) return "Khách đã gửi đánh giá xác thực cho tour này.";
  return "";
};

module.exports.list = async (req: TourRequest, res: TourResponse) => {
  const { type, categoryId, targetId, verification } = req.query;
  if((type && !["tour", "article"].includes(type)) ||
    (categoryId && !/^[a-f0-9]{24}$/i.test(categoryId)) ||
    (targetId && !/^[a-f0-9]{24}$/i.test(targetId)) ||
    (verification && !["all", "verified", "community"].includes(verification)) ||
    (verification === "verified" && type === "article") ||
    (categoryId && type !== "tour") || (targetId && !type)) {
    return res.status(400).json({ code: "error", message: "Bộ lọc không hợp lệ." });
  }
  const filter: Record<string, unknown> = {};
  const tours = await Tour.find({}).select("name category deleted").sort({ name: 1 });
  const tourCategories = new Map(tours.map(item => [String(item.id), item.category]));
  if(type) {
    filter.targetType = type;
  }
  if(categoryId) {
    const ids = tours.filter(item => item.category === categoryId).map(item => String(item.id));
    filter.targetId = { $in: targetId ? ids.filter(id => id === targetId) : ids };
  }
  if(targetId && !categoryId) {
    filter.targetId = targetId;
  }
  if(verification === "verified") {
    filter.targetType = "tour";
    filter.verifiedOrderId = { $type: "objectId" };
  } else if(verification === "community") {
    filter.verifiedOrderId = { $exists: false };
  }
  const total = await Review.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / 15));
  const page = Math.min(pages, Math.max(1, Number.parseInt(req.query.page) || 1));
  const reviews = await Review.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * 15)
    .limit(15);
  const categories = await Category.find({}).select("name parent").sort({ position: -1, name: 1 });
  const articles = await Article.find({}).select("title deleted").sort({ title: 1 });
  return res.json({
    code: "success",
    data: {
      ...contextDto(res.locals),
      pageTitle: "Đánh giá và bình luận",
      reviews: reviews.map(item => ({
        id: item.id,
        targetType: item.targetType,
        targetId: item.targetId,
        targetTitle: item.targetTitle,
        categoryId: tourCategories.get(item.targetId) || item.categoryId,
        authorName: item.authorName,
        content: item.content,
        rating: item.rating,
        verifiedPurchase: !!item.verifiedOrderId,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      })),
      categories: categories.map(item => ({ id: item.id, name: item.name, parent: item.parent || "" })),
      tours: tours.map(item => ({ id: item.id, name: item.name, category: item.category, deleted: item.deleted })),
      articles: articles.map(item => ({ id: item.id, title: item.title, deleted: item.deleted })),
      total, page, pages
    }
  });
};

module.exports.listInvitations = async (req: TourRequest, res: TourResponse) => {
  const status = String(req.query.status || "all");
  const keyword = String(req.query.keyword || "").trim().slice(0, 100);
  const requestedPage = Number.parseInt(String(req.query.page || "1"), 10);
  if(!["all", "pending", "sending", "sent", "failed"].includes(status) ||
    !Number.isSafeInteger(requestedPage) || requestedPage < 1 || requestedPage > 100000) {
    return res.status(400).json({ code: "error", message: "Bộ lọc thư mời không hợp lệ." });
  }

  const baseFilter: Record<string, unknown> = { key: invitationKeyPattern };
  if(keyword) {
    const keywordPattern = new RegExp(escapeRegex(keyword), "i");
    baseFilter.$or = [
      { email: keywordPattern },
      { subject: keywordPattern }
    ];
  }
  const filter = { ...baseFilter } as Record<string, unknown>;
  if(status !== "all") filter.status = status;

  const countByStatus = async value => Mail.countDocuments({
    ...baseFilter,
    status: value
  });
  const [total, pending, sending, sent, failed] = await Promise.all([
    Mail.countDocuments(filter),
    countByStatus("pending"),
    countByStatus("sending"),
    countByStatus("sent"),
    countByStatus("failed")
  ]);
  const pages = Math.max(1, Math.ceil(total / 20));
  const page = Math.min(requestedPage, pages);
  const jobs = await Mail.find(filter)
    .sort({ updatedAt: -1, _id: -1 })
    .skip((page - 1) * 20)
    .limit(20)
    .lean();

  const parsed = jobs.map(job => ({ job, ...invitationIds(job.key) }));
  const orderIds = [...new Set(parsed.map(item => item.orderId))]
    .filter(id => mongoose.isValidObjectId(id));
  const tourIds = [...new Set(parsed.map(item => item.tourId))]
    .filter(id => mongoose.isValidObjectId(id));
  const orders = orderIds.length ? await Order.find({ _id: { $in: orderIds } })
    .select("code fullName customerId status paymentStatus deleted items")
    .lean() : [];
  const tours = tourIds.length ? await Tour.find({ _id: { $in: tourIds } })
    .select("name slug")
    .lean() : [];
  const orderById = new Map<string, any>(orders.map(order => [String(order._id), order]));
  const tourById = new Map<string, any>(tours.map(tour => [String(tour._id), tour]));
  const customerIds = [...new Set(orders.map(order => String(order.customerId || "")))]
    .filter(id => mongoose.isValidObjectId(id));
  const customers = customerIds.length ? await Customer.find({ _id: { $in: customerIds } })
    .select("email reviewOptIn")
    .lean() : [];
  const customerById = new Map<string, any>(customers.map(customer => [String(customer._id), customer]));
  const reviews = orderIds.length && tourIds.length ? await Review.find({
    targetType: "tour",
    verifiedOrderId: { $in: orderIds },
    targetId: { $in: tourIds }
  }).select("verifiedOrderId targetId").lean() : [];
  const reviewKeys = new Set(reviews.map(review =>
    String(review.verifiedOrderId) + ":" + String(review.targetId)
  ));
  const visibleFilter = await require("../../helpers/tour.helper").visibleFilter();
  const visibleTours = tourIds.length ? await Tour.find({
    ...visibleFilter,
    _id: { $in: tourIds }
  }).select("_id").lean() : [];
  const visibleTourIds = new Set(visibleTours.map(tour => String(tour._id)));

  return res.json({
    code: "success",
    data: {
      ...contextDto(res.locals),
      pageTitle: "Theo dõi thư mời đánh giá",
      invitations: parsed.map(({ job, orderId, tourId }) => {
        const order = orderById.get(orderId);
        const tour = tourById.get(tourId);
        const item = order?.items?.find(detail => String(detail.tourId) === tourId);
        const customer = order?.customerId
          ? customerById.get(String(order.customerId))
          : null;
        const reviewExists = reviewKeys.has(orderId + ":" + tourId);
        const blockReason = retryBlockReason({
          order,
          item,
          customer,
          tourIsVisible: visibleTourIds.has(tourId),
          reviewExists
        });
        return {
          id: String(job._id),
          orderCode: order?.code || "Không tìm thấy đơn",
          customerName: order?.fullName || "Khách hàng",
          email: job.email,
          tourName: tour?.name || item?.name || "Tour không còn hiển thị",
          status: job.status,
          attempts: job.attempts || 0,
          manualRetries: job.manualRetries || 0,
          lastManualRetryAt: job.lastManualRetryAt || null,
          createdAt: job.createdAt,
          updatedAt: job.updatedAt,
          sentAt: job.sentAt || null,
          canRetry: job.status === "failed" && !blockReason,
          retryBlockReason: job.status === "failed" ? blockReason : ""
        };
      }),
      counts: { pending, sending, sent, failed },
      total,
      page,
      pages
    }
  });
};

module.exports.getInvitationReport = async (req: TourRequest, res: TourResponse) => {
  const startDateValue = String(req.query.startDate || "");
  const endDateValue = String(req.query.endDate || "");
  const selectedTourId = String(req.query.tourId || "all").toLowerCase();
  if(!moment(startDateValue, "YYYY-MM-DD", true).isValid() ||
    !moment(endDateValue, "YYYY-MM-DD", true).isValid() ||
    (selectedTourId !== "all" && !/^[a-f0-9]{24}$/.test(selectedTourId))) {
    return res.status(400).json({ code: "error", message: "Khoảng ngày hoặc tour không hợp lệ." });
  }

  const startDate = new Date(startDateValue + "T00:00:00.000+07:00");
  const endDate = new Date(endDateValue + "T23:59:59.999+07:00");
  const maximumPeriod = 366 * 24 * 60 * 60 * 1000;
  if(startDate > endDate || endDate.getTime() - startDate.getTime() + 1 > maximumPeriod) {
    return res.status(400).json({ code: "error", message: "Khoảng báo cáo tối đa là 366 ngày." });
  }

  const periodFilter = {
    key: invitationKeyPattern,
    $or: [
      { status: "sent", sentAt: { $gte: startDate, $lte: endDate } },
      {
        status: { $in: ["pending", "sending", "failed"] },
        updatedAt: { $gte: startDate, $lte: endDate }
      }
    ]
  };
  const reportFilter = { ...periodFilter };
  if(selectedTourId !== "all") {
    reportFilter.key = new RegExp("^review-followup:[a-f0-9]{24}:" + selectedTourId + "$", "i");
  }

  const [tourIdRows, reportRows] = await Promise.all([
    Mail.aggregate([
      { $match: periodFilter },
      { $project: { tourId: { $arrayElemAt: [{ $split: ["$key", ":"] }, 2] } } },
      { $group: { _id: "$tourId" } },
      { $sort: { _id: 1 } },
      { $limit: 500 }
    ]),
    Mail.aggregate([
      { $match: reportFilter },
      { $addFields: { keyParts: { $split: ["$key", ":"] } } },
      { $addFields: {
        orderObjectId: { $toObjectId: { $arrayElemAt: ["$keyParts", 1] } },
        tourId: { $arrayElemAt: ["$keyParts", 2] }
      } },
      { $lookup: {
        from: Review.collection.name,
        let: {
          orderObjectId: "$orderObjectId",
          tourId: "$tourId",
          sentAt: "$sentAt",
          status: "$status"
        },
        pipeline: [
          { $match: { $expr: { $and: [
            { $eq: ["$$status", "sent"] },
            { $eq: ["$targetType", "tour"] },
            { $eq: ["$targetId", "$$tourId"] },
            { $eq: ["$verifiedOrderId", "$$orderObjectId"] },
            { $gte: ["$createdAt", "$$sentAt"] },
            { $lte: ["$createdAt", endDate] }
          ] } } },
          { $limit: 1 },
          { $project: { _id: 1 } }
        ],
        as: "matchedReviews"
      } },
      { $addFields: { hasReview: { $gt: [{ $size: "$matchedReviews" }, 0] } } },
      { $group: {
        _id: "$tourId",
        pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
        sending: { $sum: { $cond: [{ $eq: ["$status", "sending"] }, 1, 0] } },
        sent: { $sum: { $cond: [{ $eq: ["$status", "sent"] }, 1, 0] } },
        failed: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } },
        reviews: { $sum: { $cond: [
          { $and: [{ $eq: ["$status", "sent"] }, "$hasReview"] },
          1,
          0
        ] } }
      } }
    ])
  ]);

  const optionIds: string[] = [...new Set<string>(tourIdRows.map(row => String(row._id)))]
    .filter(id => mongoose.isValidObjectId(id));
  if(selectedTourId !== "all" && !optionIds.includes(selectedTourId)) {
    optionIds.push(selectedTourId);
  }
  const tours = optionIds.length ? await Tour.find({ _id: { $in: optionIds } })
    .select("name")
    .lean() : [];
  const tourNameById = new Map<string, string>(tours.map(tour => [String(tour._id), String(tour.name || "Tour đã xóa")]));
  const tourOptions = optionIds.map(id => ({
    id,
    name: tourNameById.get(id) || "Tour đã xóa (" + id.slice(-6) + ")"
  })).sort((left, right) => left.name.localeCompare(right.name, "vi"));
  const rowByTourId = new Map<string, any>(reportRows.map(row => [String(row._id), row]));
  const requestedIds: string[] = selectedTourId === "all" ? [...rowByTourId.keys()] : [selectedTourId];
  const byTour = requestedIds.map(tourId => {
    const row = rowByTourId.get(tourId) || {};
    const sent = Number(row.sent || 0);
    const reviews = Number(row.reviews || 0);
    return {
      tourId,
      tourName: tourNameById.get(tourId) || "Tour đã xóa (" + tourId.slice(-6) + ")",
      pending: Number(row.pending || 0),
      sending: Number(row.sending || 0),
      sent,
      failed: Number(row.failed || 0),
      reviews,
      conversionRate: sent ? Number((reviews * 100 / sent).toFixed(1)) : 0
    };
  }).sort((left, right) => right.sent - left.sent || left.tourName.localeCompare(right.tourName, "vi"));
  const summary = byTour.reduce((total, row) => ({
    pending: total.pending + row.pending,
    sending: total.sending + row.sending,
    sent: total.sent + row.sent,
    failed: total.failed + row.failed,
    reviews: total.reviews + row.reviews
  }), { pending: 0, sending: 0, sent: 0, failed: 0, reviews: 0 });

  return res.json({
    code: "success",
    data: {
      ...contextDto(res.locals),
      period: {
        startDate: startDateValue,
        endDate: endDateValue,
        timeZone: "Asia/Ho_Chi_Minh"
      },
      summary: {
        ...summary,
        conversionRate: summary.sent ? Number((summary.reviews * 100 / summary.sent).toFixed(1)) : 0
      },
      tours: tourOptions,
      byTour
    }
  });
};

module.exports.retryInvitation = async (req: TourRequest, res: TourResponse) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ code: "error", message: "Thư mời không hợp lệ." });
  }
  const job = await Mail.findOne({ _id: req.params.id, key: invitationKeyPattern });
  if(!job) return res.status(404).json({ code: "error", message: "Không tìm thấy thư mời." });
  if(job.status !== "failed") {
    return res.status(409).json({ code: "error", message: "Chỉ thư mời thất bại mới được xếp lại." });
  }

  const { orderId, tourId } = invitationIds(job.key);
  if(!mongoose.isValidObjectId(orderId) || !mongoose.isValidObjectId(tourId)) {
    return res.status(409).json({ code: "error", message: "Thông tin đơn hoặc tour của thư mời không hợp lệ." });
  }
  const order = await Order.findOne({ _id: orderId, deleted: false });
  const tour = await Tour.findById(tourId);
  const customer = order?.customerId ? await Customer.findById(order.customerId) : null;
  const item = order?.items?.find(detail => String(detail.tourId) === tourId);
  const visibleFilter = await require("../../helpers/tour.helper").visibleFilter();
  const tourIsVisible = !!await Tour.exists({ ...visibleFilter, _id: tourId });
  const reviewExists = !!await Review.exists({
    targetType: "tour",
    targetId: tourId,
    verifiedOrderId: orderId
  });
  const blockReason = retryBlockReason({ order, item, customer, tourIsVisible, reviewExists });
  if(blockReason || !tour?.slug || !customer?.email) {
    return res.status(409).json({
      code: "error",
      message: blockReason || "Tour hoặc email khách hàng không còn khả dụng."
    });
  }

  const frontendBase = String(
    process.env.FRONTEND_URL || process.env.SITE_URL || "https://tourdulichreact-zeta.vercel.app"
  ).replace(/\/+$/, "");
  const reviewUrl = new URL("/tour/" + encodeURIComponent(tour.slug), frontendBase + "/");
  reviewUrl.hash = "verified-reviews-title";
  const subject = "Mời đánh giá " + String(tour.name || "tour").replace(/[\r\n]+/g, " ") + " · " + order.code;
  const content = `<p>Xin chào ${escapeHtml(order.fullName || "Quý khách")},</p>` +
    `<p>Cảm ơn bạn đã đồng hành cùng chúng tôi trong tour <strong>${escapeHtml(tour.name)}</strong> ` +
    `thuộc đơn ${escapeHtml(order.code)}.</p>` +
    `<p>Hãy <a href="${escapeHtml(reviewUrl.toString())}">đánh giá tour đã mua</a> ` +
    "để chia sẻ trải nghiệm thực tế của bạn.</p>";
  const retriedAt = new Date();
  const updated = await Mail.findOneAndUpdate({
    _id: job._id,
    status: "failed"
  }, {
    $set: {
      email: customer.email,
      subject,
      content,
      status: "pending",
      attempts: 0,
      nextAt: retriedAt,
      lastManualRetryAt: retriedAt,
      lastManualRetryBy: String(req.account?.id || "")
    },
    $inc: { manualRetries: 1 },
    $unset: { leaseUntil: 1 }
  }, { new: true });
  if(!updated) {
    return res.status(409).json({ code: "error", message: "Thư mời đã được một người khác xử lý." });
  }
  return res.json({
    code: "success",
    message: "Đã xếp lại thư mời. Worker sẽ gửi sau khi kiểm tra consent lần cuối.",
    data: {
      id: String(updated._id),
      status: updated.status,
      attempts: updated.attempts,
      manualRetries: updated.manualRetries,
      lastManualRetryAt: updated.lastManualRetryAt
    }
  });
};
