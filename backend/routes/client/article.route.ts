export {};
const router = require("express").Router();
const Article = require("../../models/article.model");
const { pagination } = require("../../helpers/data.helper");

router.get("/", async (req: TourRequest, res: TourResponse) => {
  const find = { deleted: false, status: "active" };
  const pages = await pagination(Article, find, req.query);
  const articles = await Article.find(find)
    .select("-content -createdBy -updatedBy")
    .sort({ createdAt: -1, _id: -1 })
    .limit(pages.limit)
    .skip(pages.skip);
  return res.json({ code: "success", data: { articles, pagination: pages } });
});

router.get("/:slug", async (req: TourRequest, res: TourResponse) => {
  const article = await Article.findOne({ slug: req.params.slug, deleted: false, status: "active" })
    .select("-createdBy -updatedBy");
  if(!article) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy bài viết." });
  }
  return res.json({ code: "success", data: { article } });
});

module.exports = router;
