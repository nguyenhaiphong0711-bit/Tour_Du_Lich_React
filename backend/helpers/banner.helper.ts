export {};
const Banner = require("../models/banner.model");
const Tour = require("../models/tour.model");
const Category = require("../models/category.model");
const tourHelper = require("./tour.helper");
const categoryHelper = require("./category.helper");

module.exports.homeBanners = async () => {
  const banners = await Banner.find({ deleted: false, status: "active" })
    .sort({ position: 1, _id: 1 })
    .lean();
  const visible = await tourHelper.visibleFilter();
  const categoryIds = await categoryHelper.visibleIds();
  const tourIds = banners.filter(item => item.target === "tour").map(item => item.targetId);
  const targetCategoryIds = banners.filter(item => item.target === "category").map(item => item.targetId);
  const tours = await Tour.find({ ...visible, _id: { $in: tourIds } }).select("slug").lean();
  const categories = await Category.find({ _id: { $in: targetCategoryIds.filter(id => categoryIds.includes(id)) } })
    .select("slug").lean();
  const tourSlugs = new Map(tours.map(item => [String(item._id), item.slug]));
  const categorySlugs = new Map(categories.map(item => [String(item._id), item.slug]));
  const result = [];
  for(const banner of banners) {
    let href = banner.href;
    if(banner.target === "tour") {
      const slug = tourSlugs.get(banner.targetId);
      href = slug ? `/tour/${slug}` : "";
    } else if(banner.target === "category") {
      const slug = categorySlugs.get(banner.targetId);
      href = slug ? `/category/${slug}` : "";
    }
    if(href && banner.image) {
      result.push({ id: String(banner._id), title: banner.title, image: banner.image, placement: banner.placement, href });
    }
  }
  return result;
};
