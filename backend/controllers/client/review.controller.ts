export {};
const crypto = require("node:crypto");
const Joi = require("joi");
const Review = require("../../models/review.model");
const Tour = require("../../models/tour.model");
const Article = require("../../models/article.model");
const tourHelper = require("../../helpers/tour.helper");

const cookieName = "review_owner";
const hash = token => crypto.createHash("sha256").update(token).digest("hex");
const ownerHash = req => {
  const token = req.cookies?.[cookieName];
  return typeof token === "string" && /^[a-f0-9]{64}$/.test(token) ? hash(token) : "";
};

const validate = (body, type) => Joi.object({
  authorName: Joi.string().trim().min(2).max(80).required(),
  content: Joi.string().trim().min(3).max(2000).required(),
  rating: type === "tour" ? Joi.number().integer().min(1).max(5).required() :
    Joi.number().integer().min(1).max(5).allow(null).optional()
}).validate(body, { convert: false });

const target = async (type, slug) => {
  if(type === "tour") {
    return Tour.findOne({ ...await tourHelper.visibleFilter(), slug });
  }
  if(type === "article") {
    return Article.findOne({ slug, status: "active", deleted: false });
  }
  return null;
};

const reviewDto = (item, owner) => ({
  id: String(item._id),
  authorName: item.authorName,
  content: item.content,
  rating: item.rating,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
  verifiedPurchase: !!item.verifiedOrderId,
  canEdit: !!owner && item.ownerHash === owner
});

module.exports.list = async (req: TourRequest, res: TourResponse) => {
  const { type, slug } = req.params;
  const item = await target(type, slug);
  if(!item) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy nội dung." });
  }
  const page = Math.max(1, Math.min(100000, Number.parseInt(String(req.query.page)) || 1));
  const filter = { targetType: type, targetId: String(item.id) };
  const total = await Review.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / 10));
  const current = Math.min(page, pages);
  const rows = await Review.find(filter).select("+ownerHash")
    .sort({ createdAt: -1, _id: -1 }).skip((current - 1) * 10).limit(10);
  const summary = await Review.aggregate([
    { $match: filter },
    { $group: { _id: null, average: { $avg: "$rating" }, rated: { $sum: { $cond: [{ $isNumber: "$rating" }, 1, 0] } } } }
  ]);
  return res.json({
    code: "success",
    data: {
      reviews: rows.map(row => reviewDto(row, ownerHash(req))),
      total, page: current, pages,
      average: summary[0]?.average || 0,
      rated: summary[0]?.rated || 0
    }
  });
};

module.exports.create = async (req: TourRequest, res: TourResponse) => {
  const { type, slug } = req.params;
  const item = await target(type, slug);
  if(!item) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy nội dung." });
  }
  const { error, value } = validate(req.body, type);
  if(error) {
    return res.status(400).json({ code: "error", message: "Kiểm tra tên, nội dung và số sao từ 1 đến 5." });
  }
  let owner = ownerHash(req);
  if(!owner) {
    const token = crypto.randomBytes(32).toString("hex");
    owner = hash(token);
    res.cookie(cookieName, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: !!req.secure || (process.env.FRONTEND_URL || "").startsWith("https://"),
      path: "/api/v1",
      maxAge: 365 * 24 * 60 * 60 * 1000
    });
  }
  const review = await Review.create({
    ...value,
    targetType: type,
    targetId: String(item.id),
    targetTitle: item.name || item.title,
    categoryId: type === "tour" ? item.category || "" : "",
    ownerHash: owner
  });
  return res.status(201).json({ code: "success", data: { review: reviewDto(review, owner) } });
};

module.exports.change = async (req: TourRequest, res: TourResponse) => {
  const owner = ownerHash(req);
  if(!owner || !/^[a-f0-9]{24}$/i.test(req.params.id)) {
    return res.status(403).json({ code: "error", message: "Bạn không có quyền sửa nhận xét này." });
  }
  const review = await Review.findOne({ _id: req.params.id, ownerHash: owner }).select("+ownerHash");
  if(!review) {
    return res.status(403).json({ code: "error", message: "Bạn không có quyền sửa nhận xét này." });
  }
  if(req.method === "DELETE") {
    await Review.deleteOne({ _id: review.id, ownerHash: owner });
    return res.json({ code: "success" });
  }
  const { error, value } = validate(req.body, review.targetType);
  if(error) {
    return res.status(400).json({ code: "error", message: "Kiểm tra tên, nội dung và số sao từ 1 đến 5." });
  }
  await Review.updateOne({ _id: review.id, ownerHash: owner }, { $set: { ...value, rating: value.rating ?? null } });
  return res.json({ code: "success" });
};
