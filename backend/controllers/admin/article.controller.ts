export {};
const mongoose = require("mongoose");
const slugify = require("slugify");
const Article = require("../../models/article.model");
const { cleanHtml } = require("../../helpers/data.helper");
const responseHelper = require("../../helpers/response.helper");
const operations = require("../../helpers/operations.helper");

module.exports.list = async (req: TourRequest, res: TourResponse) => {
  const find: Record<string, unknown> = { deleted: false };
  if(typeof req.query.keyword === "string" && req.query.keyword.trim()) {
    const { escapeRegex } = require("../../helpers/data.helper");
    find.title = new RegExp(escapeRegex(req.query.keyword.trim()), "i");
  }
  const pagination = await require("../../helpers/data.helper").pagination(Article, find, req.query);
  const articles = await Article.find(find)
    .select("-content")
    .sort({ createdAt: -1, _id: -1 })
    .limit(pagination.limit)
    .skip(pagination.skip);
  responseHelper.page(req, res, "admin/pages/article-list", {
    pageTitle: "Quản lý tin tức", articles, pagination
  });
};

module.exports.save = async (req: TourRequest, res: TourResponse) => {
  const { title, summary, image, content, status } = req.body;
  if(typeof title !== "string" || !title.trim() || title.trim().length > 160 ||
    typeof summary !== "string" || !summary.trim() || summary.length > 500 ||
    typeof image !== "string" || !/^https:\/\/[^\s]+$|^\/assets\/images\/[a-zA-Z0-9._-]+$/.test(image) ||
    typeof content !== "string" || content.length > 200000 ||
    !["active", "inactive"].includes(status)) {
    return res.status(400).json({ code: "error", message: "Kiểm tra tiêu đề, tóm tắt, ảnh và nội dung bài viết." });
  }
  const cleaned = cleanHtml(content);
  if(!cleaned.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, "").trim()) {
    return res.status(400).json({ code: "error", message: "Nội dung bài viết không được để trống." });
  }
  const value = { title: title.trim(), summary: summary.trim(), image, content: cleaned, status, updatedBy: req.account.id };
  if(req.params.id) {
    if(!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ code: "error", message: "Bài viết không hợp lệ." });
    }
    const before = await Article.findOne({ _id: req.params.id, deleted: false })
      .select("title status image")
      .lean();
    if(!before) {
      return res.status(404).json({ code: "error", message: "Không tìm thấy bài viết." });
    }
    const updated = await Article.findOneAndUpdate(
      { _id: req.params.id, deleted: false },
      value,
      { new: true, runValidators: true }
    ).select("title status image").lean();
    if(!updated) return res.status(404).json({ code: "error", message: "Không tìm thấy bài viết." });
    await operations.auditChange({
      action: "article.updated",
      actor: req.account.id,
      entityType: "article",
      entityId: updated._id,
      before,
      after: updated
    });
  } else {
    const id = new mongoose.Types.ObjectId();
    const base = slugify(title.trim(), { lower: true, strict: true, locale: "vi" }).slice(0, 120) || "tin-tuc";
    const created = await Article.create({ ...value, _id: id, slug: `${base}-${id}`, createdBy: req.account.id });
    await operations.auditChange({
      action: "article.created",
      actor: req.account.id,
      entityType: "article",
      entityId: created.id,
      after: { title: created.title, status: created.status, image: created.image }
    });
  }
  return res.json({ code: "success", message: "Đã lưu bài viết." });
};

module.exports.remove = async (req: TourRequest, res: TourResponse) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ code: "error", message: "Bài viết không hợp lệ." });
  }
  const before = await Article.findOne({ _id: req.params.id, deleted: false })
    .select("title status")
    .lean();
  if(!before) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy bài viết." });
  }
  await Article.updateOne({ _id: req.params.id, deleted: false }, {
    deleted: true, updatedBy: req.account.id
  });
  await operations.auditChange({
    action: "article.deleted",
    actor: req.account.id,
    entityType: "article",
    entityId: req.params.id,
    before,
    after: { deleted: true }
  });
  return res.json({ code: "success", message: "Đã xóa bài viết." });
};

module.exports.form = async (req: TourRequest, res: TourResponse) => {
  let article = null;
  if(req.params.id) {
    if(!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ code: "error", message: "Không tìm thấy bài viết." });
    }
    article = await Article.findOne({ _id: req.params.id, deleted: false });
    if(!article) {
      return res.status(404).json({ code: "error", message: "Không tìm thấy bài viết." });
    }
  }
  return responseHelper.page(req, res, "admin/pages/article-form", {
    pageTitle: article ? "Chỉnh sửa bài viết" : "Thêm bài viết", article
  });
};

module.exports.initialize = async (req: TourRequest, res: TourResponse) => {
  if(await Article.exists({ deleted: false })) {
    return res.status(409).json({ code: "error", message: "Đã có bài viết trong hệ thống." });
  }
  const articles = require("../../content/travel-articles");
  const initialArticles = articles.map(article => ({
    updateOne: {
      filter: { slug: article.slug },
      update: { $setOnInsert: { ...article, content: cleanHtml(article.content), status: "active", deleted: false, createdBy: req.account.id, updatedBy: req.account.id } },
      upsert: true
    }
  }));
  await Article.bulkWrite(initialArticles);
  await operations.auditChange({
    action: "article.initialized",
    actor: req.account.id,
    entityType: "article",
    entityId: "bulk",
    after: { count: initialArticles.length }
  });
  return res.json({ code: "success", message: "Đã tạo bài viết du lịch mẫu." });
};
