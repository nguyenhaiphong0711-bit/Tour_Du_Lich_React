export {};
const responseHelper = require("../../helpers/response.helper");
const { pick } = require("../../helpers/data.helper");
const Joi = require("joi");
const SettingWebsiteInfo = require("../../models/setting-website-info.model");
const Category = require("../../models/category.model");
const categoryHelper = require("../../helpers/category.helper");
const { saveBrandingImage } = require("../../helpers/branding-image.helper");

module.exports.list = async (req: TourRequest, res: TourResponse) => {
  responseHelper.page(req, res, "admin/pages/setting-list", {
    pageTitle: "Cài đặt chung"
  });
}

module.exports.websiteInfo = async (req: TourRequest, res: TourResponse) => {
  const record = await SettingWebsiteInfo.findOne({}) || {};

  // Danh sách danh mục
  const categoryList = await Category.find({});
  const categoryTree = categoryHelper.buildCategoryTree(categoryList, "");
  // Hết Danh sách danh mục

  responseHelper.page(req, res, "admin/pages/setting-website-info", {
    pageTitle: "Thông tin website",
    record: record,
    categoryList: categoryTree
  });
}

module.exports.websiteInfoPatch = async (req: TourRequest, res: TourResponse) => {
  const clearLogo = req.body.clearLogo === "true",
    clearFavicon = req.body.clearFavicon === "true";
  req.body = pick(req.body, ["websiteName", "phone", "email", "address", "categoryIdSection4",
    "bankName", "bankAccountName", "bankAccountNumber"
  ]);
  const validation = Joi.object({
      websiteName: Joi.string()
        .trim()
        .min(2)
        .max(150)
        .required(),
      phone: Joi.string()
        .max(30)
        .allow(""),
      email: Joi.string()
        .email()
        .allow(""),
      address: Joi.string()
        .max(500)
        .allow(""),
      categoryIdSection4: Joi.string()
        .hex()
        .length(24)
        .allow(""),
      bankName: Joi.string()
        .max(100)
        .allow(""),
      bankAccountName: Joi.string()
        .max(100)
        .allow(""),
      bankAccountNumber: Joi.string()
        .pattern(/^[0-9 ]*$/)
        .max(40)
        .allow("")
    })
    .validate(req.body);
  if(validation.error) {
    return res.status(400)
      .json({
        code: "error",
        message: "Thông tin website hoặc tài khoản ngân hàng không hợp lệ."
      });
  }
  if(req.body.categoryIdSection4 && !await Category.exists({
      _id: req.body.categoryIdSection4,
      status: "active",
      deleted: false
    })) {
    return res.json({
      code: "error",
      message: "Danh mục trang chủ không hợp lệ."
    });
  }
  if(req.files && req.files.logo) {
    req.body.logo = req.files.logo[0].path;
  } else if(clearLogo) {
    req.body.logo = "";
  }

  if(req.files && req.files.favicon) {
    req.body.favicon = req.files.favicon[0].path;
  } else if(clearFavicon) {
    req.body.favicon = "";
  }

  const countRecord = await SettingWebsiteInfo.countDocuments({});
  if(countRecord > 0) {
    await SettingWebsiteInfo.updateOne({}, req.body);
  } else {
    const newRecord = new SettingWebsiteInfo(req.body);
    await newRecord.save();
  }

  res.json({
    code: "success",
    message: "Cập nhật thành công!"
  })
}

// Logo trang chủ
module.exports.branding = async (req: TourRequest, res: TourResponse) => {
  const record = await SettingWebsiteInfo.findOne({}) || {};

  responseHelper.page(req, res, "admin/pages/setting-branding", {
    pageTitle: "Logo trang chủ",
    record: record
  });
};

module.exports.brandingPatch = async (req: TourRequest, res: TourResponse) => {
  const { error } = Joi.object({
    clearLogo: Joi.string().valid("true", "false")
  }).validate(req.body);

  if(error) {
    return res.status(400).json({
      code: "error",
      message: "Thông tin logo không hợp lệ."
    });
  }

  const record = await SettingWebsiteInfo.findOne({});
  let logo = record?.logo || "";

  if(req.file) {
    const file = req.file as unknown as { buffer: Buffer; mimetype: string };
    const saved = await saveBrandingImage(file.buffer, file.mimetype);
    if (!saved) {
      return res.status(400).json({ code: "error", message: "Nội dung ảnh logo không hợp lệ." });
    }
    logo = saved;
  } else if(req.body.clearLogo === "true") {
    logo = "";
  } else {
    return res.status(400).json({
      code: "error",
      message: "Vui lòng chọn ảnh logo hoặc chọn gỡ logo hiện tại."
    });
  }

  await SettingWebsiteInfo.findOneAndUpdate({}, {
    $set: {
      logo: logo
    },
    $setOnInsert: {
      websiteName: "Travel Studio"
    }
  }, {
    upsert: true,
    runValidators: true
  });

  res.json({
    code: "success",
    message: logo ? "Đã cập nhật logo trang chủ!" : "Đã gỡ logo trang chủ!",
    logo: logo
  });
};
// Hết Logo trang chủ
