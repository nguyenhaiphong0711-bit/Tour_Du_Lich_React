export {};

interface CountModel {
  countDocuments: (filter: Record<string, unknown>) => PromiseLike<number>;
}
const sanitizeHtml = require("sanitize-html");

module.exports.pick = (body: Record<string, unknown>, fields: readonly string[]): Record<string, unknown> => {
  const data: Record<string, unknown> = {};
  for(const field of fields) {
    if(Object.hasOwn(body, field)) {
      data[field] = body[field];
    }
  }
  return data;
};

module.exports.cleanHtml = (html = ""): string => sanitizeHtml(html, {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img", "h1", "h2"]),
  allowedAttributes: {
    a: ["href", "title", "target"],
    img: ["src", "alt", "width", "height"]
  },
  allowedSchemes: ["http", "https", "mailto", "tel"]
});

module.exports.escapeRegex = (value = ""): string => String(value)
  .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

module.exports.pagination = async (Model: CountModel, find: Record<string, unknown>, query: { page?: unknown }, limit = 12) => {
  const totalRecord = await Model.countDocuments(find);
  const totalPage = Math.max(1, Math.ceil(totalRecord / limit));
  const page = Math.min(totalPage, Math.max(1, parseInt(String(query.page)) || 1));
  return {
    totalRecord,
    totalPage,
    page,
    limit,
    skip: (page - 1) * limit
  };
};
