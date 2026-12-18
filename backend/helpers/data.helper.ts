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
  allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img", "h1", "h2", "s", "u"]),
  allowedAttributes: {
    "*": ["style"],
    a: ["href", "title", "target"],
    img: ["src", "alt", "width", "height"],
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan", "scope"],
    col: ["span"],
    ol: ["start", "type"],
    code: ["class"]
  },
  // Giữ định dạng văn bản TinyMCE; chỉ cho phép CSS trình bày, không URL/script.
  allowedStyles: {
    "*": {
      "text-align": [/^(left|right|center|justify)$/],
      "font-family": [/^[a-zA-Z\s,'"-]+$/],
      "font-size": [/^\d+(\.\d+)?(px|pt|em|rem|%)$/],
      "font-weight": [/^(normal|bold|[1-9]00)$/],
      "font-style": [/^(normal|italic|oblique)$/],
      "text-decoration": [/^(none|underline|line-through)( (underline|line-through))?$/],
      "color": [/^#[\da-fA-F]{3,8}$/, /^rgba?\([\d\s.,%]+\)$/, /^[a-zA-Z]+$/],
      "background-color": [/^#[\da-fA-F]{3,8}$/, /^rgba?\([\d\s.,%]+\)$/, /^[a-zA-Z]+$/],
      "line-height": [/^\d+(\.\d+)?(px|pt|em|rem|%)?$/],
      "width": [/^\d+(\.\d+)?(px|pt|em|rem|%|mm)$/],
      "height": [/^\d+(\.\d+)?(px|pt|em|rem|%|mm)$/],
      "margin-left": [/^\d+(\.\d+)?(px|pt|em|rem|mm)$/],
      "padding-left": [/^\d+(\.\d+)?(px|pt|em|rem|mm)$/],
      "border-collapse": [/^(collapse|separate)$/],
      "border": [/^\d+(\.\d+)?px (solid|dashed|dotted) (#[\da-fA-F]{3,8}|[a-zA-Z]+)$/],
      "border-width": [/^\d+(\.\d+)?(px|pt)$/],
      "border-style": [/^(solid|dashed|dotted|none)$/],
      "border-color": [/^#[\da-fA-F]{3,8}$/, /^[a-zA-Z]+$/],
      "vertical-align": [/^(top|middle|bottom|baseline|sub|super)$/],
      "list-style-type": [/^(disc|circle|square|decimal|lower-alpha|upper-alpha|lower-roman|upper-roman)$/]
    }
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
