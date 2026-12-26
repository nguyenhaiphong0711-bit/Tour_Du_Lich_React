export {};
const responseHelper = require("../../helpers/response.helper");
const Joi = require("joi");
const Coupon = require("../../models/coupon.model");
const {
  pick
} = require("../../helpers/data.helper");
module.exports.list = async (req: TourRequest, res: TourResponse) => {
  responseHelper.page(req, res, "admin/pages/coupon-list", {
    pageTitle: "Mã giảm giá",
    couponList: await Coupon.find({})
      .sort({
        createdAt: -1
      })
      .limit(100)
  });
};
module.exports.savePost = async (req: TourRequest, res: TourResponse) => {
  const {
    error,
    value
  } = Joi.object({
      code: Joi.string()
        .uppercase()
        .pattern(/^(?!LOY-)[A-Z0-9_-]{3,40}$/)
        .required(),
      percent: Joi.number()
        .integer()
        .min(1)
        .max(100)
        .required(),
      minTotal: Joi.number()
        .integer()
        .min(0)
        .required(),
      maxDiscount: Joi.number()
        .integer()
        .min(0)
        .required(),
      usageLimit: Joi.number()
        .integer()
        .min(0)
        .max(10000000)
        .default(0),
      perCustomerLimit: Joi.number()
        .integer()
        .min(0)
        .max(10000)
        .default(0),
      claimable: Joi.boolean().default(false),
      claimLimit: Joi.number()
        .integer()
        .min(0)
        .max(10000000)
        .default(0),
      expiresAt: Joi.date()
        .greater("now")
        .required(),
      status: Joi.string()
        .valid("active", "inactive")
        .required()
    })
    .validate(req.body);
  if(error) {
    return res.status(400)
      .json({
        code: "error",
        message: "Kiểm tra mã, mức giảm, giới hạn lượt nhận/dùng và ngày hết hạn."
      });
  }
  await Coupon.findOneAndUpdate({
    code: value.code
  }, {
    $set: {
      ...value,
      updatedBy: req.account.id
    }
  }, {
    upsert: true,
    runValidators: true
  });
  res.json({
    code: "success",
    message: "Đã lưu mã giảm giá."
  });
};
module.exports.statusPatch = async (req: TourRequest, res: TourResponse) => {
  if(!/^[a-f0-9]{24}$/i.test(req.params.id)) {
    return res.status(400)
      .json({
        code: "error",
        message: "Mã định danh không hợp lệ."
      });
  }
  if(!["active", "inactive"].includes(req.body.status)) {
    return res.status(400)
      .json({
        code: "error",
        message: "Trạng thái không hợp lệ."
      });
  }
  const result = await Coupon.updateOne({
    _id: req.params.id
  }, {
    $set: pick(req.body, ["status"])
  });
  if(!result.matchedCount) {
    return res.status(404)
      .json({
        code: "error",
        message: "Không tìm thấy mã giảm giá."
      });
  }
  res.json({
    code: "success",
    message: "Đã cập nhật."
  });
};
