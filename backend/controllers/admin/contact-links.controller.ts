export {};
const Joi = require("joi");
const SettingWebsiteInfo = require("../../models/setting-website-info.model");
const { contextDto } = require("../../src/helpers/dto");

const link = Joi.string().trim().max(1000).uri({ scheme: ["https"] }).allow("").required();
const schema = Joi.object({
  facebookUrl: link,
  zaloUrl: link,
  supportPhone: Joi.string().trim().pattern(/^\+?[0-9][0-9 ()-]{7,24}$/).allow("").required()
});

module.exports.get = async (req, res) => {
  const record = await SettingWebsiteInfo.findOne({});
  res.json({
    code: "success",
    data: {
      ...contextDto(res.locals),
      contactLinks: {
        facebookUrl: record?.facebookUrl || "",
        zaloUrl: record?.zaloUrl || "",
        supportPhone: record?.supportPhone ?? record?.phone ?? ""
      }
    }
  });
};

module.exports.patch = async (req, res) => {
  const { error, value } = schema.validate(req.body);
  if(error) {
    return res.status(400).json({
      code: "error",
      message: "Nhập liên kết HTTPS hợp lệ và số điện thoại đúng định dạng."
    });
  }
  for(const url of [value.facebookUrl, value.zaloUrl]) {
    if(url) {
      const parsed = new URL(url);
      if(parsed.username || parsed.password) {
        return res.status(400).json({ code: "error", message: "Liên kết không được chứa thông tin đăng nhập." });
      }
    }
  }
  await SettingWebsiteInfo.updateOne({}, { $set: value }, { upsert: true });
  res.json({ code: "success", message: "Đã lưu liên kết tư vấn." });
};
