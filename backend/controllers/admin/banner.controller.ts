export {};
const mongoose = require("mongoose");
const Banner = require("../../models/banner.model");
const Tour = require("../../models/tour.model");
const Category = require("../../models/category.model");
const Article = require("../../models/article.model");
const responseHelper = require("../../helpers/response.helper");

const validId = (value: string) => /^[a-f0-9]{24}$/i.test(value || "");
const safeImage = (value: string) => /^https:\/\//i.test(value) || /^\/assets\/images\/[a-zA-Z0-9._-]+$/.test(value);
const safeHref = (value: string) => /^\/search(?:\?[a-zA-Z0-9%_=&+.-]*)?$/.test(value) ||
  /^\/category\/[a-zA-Z0-9_-]+$/.test(value) || /^\/tour\/[a-zA-Z0-9_-]+$/.test(value);

module.exports.list = async (req: TourRequest, res: TourResponse) => {
  const banners = await Banner.find({ deleted: false }).sort({ placement: 1, position: 1, _id: 1 });
  const tours = await Tour.find({ deleted: false }).select("name slug avatar images status").sort({ name: 1 });
  const categories = await Category.find({ deleted: false }).select("name slug avatar status").sort({ name: 1 });
  const articles = await Article.find({ deleted: false }).select("title slug status").sort({ title: 1 });
  responseHelper.page(req, res, "admin/pages/banner-list", {
    pageTitle: "Quản lý banner", bannerList: banners, bannerTours: tours, bannerCategories: categories, bannerArticles: articles
  });
};

const readBanner = async (req: TourRequest) => {
  const { title, placement, source, sourceId, target, targetId, position, status } = req.body;
  if(typeof title !== "string" || !title.trim() || title.trim().length > 120 ||
    !["horizontal", "vertical", "news-left", "news-right"].includes(placement) || !["tour", "category", "article", "upload"].includes(source) ||
    !["tour", "category", "article", "promotion"].includes(target) || !["active", "inactive"].includes(status) ||
    !Number.isSafeInteger(Number(position)) || Number(position) < 0) {
    throw new Error("Thông tin banner không hợp lệ.");
  }
  let image = "";
  if(source === "upload") {
    image = String(req.body.image || "");
  } else {
    if(!validId(sourceId)) {
      throw new Error("Chọn nguồn ảnh hợp lệ.");
    }
    const Model = source === "tour" ? Tour : source === "article" ? Article : Category;
    const record = await Model.findOne({ _id: sourceId, deleted: false });
    const index = Number(req.body.imageIndex || 0);
    image = source === "article" ? String(record?.image || "") :
      source === "tour" && index > 0 ? String(record?.images?.[index - 1] || "") : String(record?.avatar || "");
  }
  if(!safeImage(image)) {
    throw new Error("Ảnh phải là ảnh HTTPS hoặc ảnh có sẵn trong dự án.");
  }
  let href = "";
  if(target === "promotion") {
    href = String(req.body.href || "");
    if(!safeHref(href)) {
      throw new Error("Liên kết ưu đãi phải trỏ tới trang tìm kiếm, danh mục hoặc tour trong website.");
    }
  } else {
    if(!validId(targetId)) {
      throw new Error("Chọn nội dung đích hợp lệ.");
    }
    const Model = target === "tour" ? Tour : target === "article" ? Article : Category;
    const record = await Model.findOne({ _id: targetId, deleted: false, status: "active" });
    if(!record) {
      throw new Error("Nội dung đích không còn hoạt động.");
    }
  }
  return {
    title: title.trim(), placement, source, sourceId: source === "upload" ? "" : sourceId,
    imageIndex: Math.max(0, Number(req.body.imageIndex) || 0), image, target,
    targetId: target === "promotion" ? "" : targetId, href, position: Number(position), status
  };
};

module.exports.save = async (req: TourRequest, res: TourResponse) => {
  try {
    const value = await readBanner(req);
    if(req.params.id) {
      if(!validId(req.params.id)) {
        return res.status(400).json({ code: "error", message: "Banner không hợp lệ." });
      }
      const result = await Banner.updateOne({ _id: req.params.id, deleted: false }, {
        ...value, updatedBy: req.account.id
      }, { runValidators: true });
      if(!result.matchedCount) {
        return res.status(404).json({ code: "error", message: "Không tìm thấy banner." });
      }
    } else {
      await Banner.create({ ...value, createdBy: req.account.id, updatedBy: req.account.id });
    }
    return res.json({ code: "success", message: "Đã lưu banner." });
  } catch(error) {
    return res.status(400).json({ code: "error", message: error instanceof Error ? error.message : "Dữ liệu không hợp lệ." });
  }
};

module.exports.remove = async (req: TourRequest, res: TourResponse) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ code: "error", message: "Banner không hợp lệ." });
  }
  const result = await Banner.updateOne({ _id: req.params.id, deleted: false }, {
    deleted: true, updatedBy: req.account.id
  });
  if(!result.matchedCount) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy banner." });
  }
  return res.json({ code: "success", message: "Đã xóa banner." });
};

module.exports.initialize = async (req: TourRequest, res: TourResponse) => {
  if(await Banner.exists({ deleted: false })) {
    return res.status(409).json({ code: "error", message: "Đã có banner. Hãy chỉnh sửa trong danh sách." });
  }
  const visible = await require("../../helpers/tour.helper").visibleFilter();
  const tours = await Tour.find({ ...visible, avatar: { $regex: /^(https:\/\/|\/assets\/images\/)/i } })
    .sort({ position: -1, _id: 1 }).limit(6);
  if(!tours.length) {
    return res.status(400).json({ code: "error", message: "Chưa có tour hoạt động với ảnh đại diện hợp lệ." });
  }
  const operations = tours.map((tour, index) => {
    const id = require("crypto").createHash("sha256").update(`initial-banner:${tour.id}`).digest("hex").slice(0, 24);
    return {
      updateOne: {
        filter: { _id: id },
        update: {
          $setOnInsert: {
            title: tour.name, placement: index < 4 ? "horizontal" : "vertical",
            source: "tour", sourceId: tour.id, imageIndex: 0, image: tour.avatar,
            target: "tour", targetId: tour.id, href: "", position: index,
            status: "active", deleted: false, createdBy: req.account.id, updatedBy: req.account.id
          }
        },
        upsert: true
      }
    };
  });
  await Banner.bulkWrite(operations);
  return res.json({ code: "success", message: "Đã tạo banner ban đầu từ ảnh tour đang hoạt động." });
};
