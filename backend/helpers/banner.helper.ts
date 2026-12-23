export {};
const Banner = require("../models/banner.model");
const Tour = require("../models/tour.model");
const Category = require("../models/category.model");
const Article = require("../models/article.model");
const tourHelper = require("./tour.helper");
const categoryHelper = require("./category.helper");

const getBanners = async placements => {
  const banners = await Banner.find({ deleted: false, status: "active", placement: { $in: placements } })
    .sort({ position: 1, _id: 1 })
    .lean();
  const visible = await tourHelper.visibleFilter();
  const categoryIds = await categoryHelper.visibleIds();
  const tourIds = banners.filter(item => item.target === "tour").map(item => item.targetId);
  const targetCategoryIds = banners.filter(item => item.target === "category").map(item => item.targetId);
  const articleIds = banners.filter(item => item.target === "article").map(item => item.targetId);
  const tours = await Tour.find({ ...visible, _id: { $in: tourIds } }).select("slug").lean();
  const categories = await Category.find({ _id: { $in: targetCategoryIds.filter(id => categoryIds.includes(id)) } })
    .select("slug").lean();
  const articles = await Article.find({ _id: { $in: articleIds }, deleted: false, status: "active" })
    .select("slug").lean();
  const tourSlugs = new Map(tours.map(item => [String(item._id), item.slug]));
  const categorySlugs = new Map(categories.map(item => [String(item._id), item.slug]));
  const articleSlugs = new Map(articles.map(item => [String(item._id), item.slug]));
  const result = [];
  for(const banner of banners) {
    let href = banner.href;
    if(banner.target === "tour") {
      const slug = tourSlugs.get(banner.targetId);
      href = slug ? `/tour/${slug}` : "";
    } else if(banner.target === "category") {
      const slug = categorySlugs.get(banner.targetId);
      href = slug ? `/category/${slug}` : "";
    } else if(banner.target === "article") {
      const slug = articleSlugs.get(banner.targetId);
      href = slug ? `/blog/${slug}` : "";
    }
    if(href && banner.image) {
      result.push({ id: String(banner._id), title: banner.title, image: banner.image, placement: banner.placement, href });
    }
  }
  return result;
};

module.exports.homeBanners = () => getBanners(["horizontal", "vertical"]);

module.exports.newsBanners = async () => {
  const banners = await getBanners(["news-left", "news-right"]);
  const configured = await Banner.find({ deleted: false, placement: { $in: ["news-left", "news-right"] } })
    .select("placement").lean();
  const needsLeft = !configured.some(item => item.placement === "news-left");
  const needsRight = !configured.some(item => item.placement === "news-right");
  // Dùng banner dọc hiện có khi chưa thiết lập quảng cáo riêng cho từng bên.
  const fallback = needsLeft || needsRight ? await getBanners(["vertical"]) : [];
  const left = banners.filter(item => item.placement === "news-left");
  const right = banners.filter(item => item.placement === "news-right");
  return [
    ...(needsLeft ? fallback.filter((_, index) => index % 2 === 0).map(item => ({ ...item, placement: "news-left" })) : left),
    ...(needsRight ? fallback.filter((_, index) => index % 2 === 1 || fallback.length === 1)
      .map(item => ({ ...item, placement: "news-right" })) : right)
  ];
};
