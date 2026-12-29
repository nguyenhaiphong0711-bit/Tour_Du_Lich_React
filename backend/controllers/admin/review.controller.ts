export {};
const Review = require("../../models/review.model");
const Tour = require("../../models/tour.model");
const Category = require("../../models/category.model");
const Article = require("../../models/article.model");
const { contextDto } = require("../../src/helpers/dto");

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
