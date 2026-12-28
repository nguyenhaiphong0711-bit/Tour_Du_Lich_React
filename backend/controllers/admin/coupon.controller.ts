export {};
const responseHelper = require("../../helpers/response.helper");
const Joi = require("joi");
const Coupon = require("../../models/coupon.model");
const CouponCustomerUsage = require("../../models/coupon-customer-usage.model");
const Customer = require("../../models/customer-account.model");
const {
  pick
} = require("../../helpers/data.helper");
const operations = require("../../helpers/operations.helper");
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
      claimOpen: Joi.boolean().default(true),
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
  const existing = await Coupon.findOne({ code: value.code });
  if(existing) {
    const claimedCount = Number(existing.claimedCount) || 0;
    const reservedCount = Number(existing.reservedCount) || 0;
    const usedCount = Number(existing.usedCount) || 0;
    if(value.claimLimit > 0 && value.claimLimit < claimedCount) {
      return res.status(409).json({
        code: "error",
        message: "Không thể giảm số lượt nhận thấp hơn số voucher khách đã lưu."
      });
    }
    if(value.usageLimit > 0 && value.usageLimit < usedCount + reservedCount) {
      return res.status(409).json({
        code: "error",
        message: "Không thể giảm giới hạn dùng thấp hơn số lượt đã dùng và đang giữ."
      });
    }
    if((claimedCount > 0 || usedCount > 0 || reservedCount > 0) &&
      ["percent", "minTotal", "maxDiscount", "perCustomerLimit", "claimable"]
        .some(key => value[key] !== existing[key])) {
      return res.status(409).json({
        code: "error",
        message: "Voucher đã có khách nhận hoặc đặt giữ chỗ; không thể đổi mức giảm, điều kiện hoặc loại voucher. Hãy tạm dừng voucher và tạo mã mới."
      });
    }
  }

  const updated = await Coupon.findOneAndUpdate({
    code: value.code
  }, {
    $set: {
      ...value,
      updatedBy: req.account.id
    }
  }, {
    new: true,
    upsert: true,
    runValidators: true
  });
  await operations.auditChange({
    action: existing ? "coupon.updated" : "coupon.created",
    actor: req.account.id,
    entityType: "coupon",
    entityId: updated.id,
    before: existing ? {
      code: existing.code,
      percent: existing.percent,
      minTotal: existing.minTotal,
      maxDiscount: existing.maxDiscount,
      usageLimit: existing.usageLimit,
      perCustomerLimit: existing.perCustomerLimit,
      claimable: existing.claimable,
      claimLimit: existing.claimLimit,
      status: existing.status,
      expiresAt: existing.expiresAt
    } : null,
    after: {
      code: updated.code,
      percent: updated.percent,
      minTotal: updated.minTotal,
      maxDiscount: updated.maxDiscount,
      usageLimit: updated.usageLimit,
      perCustomerLimit: updated.perCustomerLimit,
      claimable: updated.claimable,
      claimLimit: updated.claimLimit,
      status: updated.status,
      expiresAt: updated.expiresAt
    }
  });
  res.json({
    code: "success",
    message: "Đã lưu mã giảm giá."
  });
};
module.exports.claims = async (req: TourRequest, res: TourResponse) => {
  if(!/^[a-f0-9]{24}$/i.test(req.params.id)) {
    return res.status(400).json({ code: "error", message: "Mã voucher không hợp lệ." });
  }
  const isCsv = req.query.format === "csv";
  const page = isCsv ? 1 : Number(req.query.page || 1);
  const limit = isCsv ? 10000 : Math.min(Number(req.query.limit || 50), 100);
  if(!Number.isSafeInteger(page) || page < 1 || page > 100000 ||
    !Number.isSafeInteger(limit) || limit < 1) {
    return res.status(400).json({ code: "error", message: "Trang hoặc số dòng không hợp lệ." });
  }

  const coupon = await Coupon.findById(req.params.id).lean();
  if(!coupon) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy voucher." });
  }
  const filter = {
    couponId: String(coupon._id),
    claimedAt: { $exists: true, $ne: null }
  };
  const [total, usage] = await Promise.all([
    CouponCustomerUsage.countDocuments(filter),
    CouponCustomerUsage.find(filter)
      .sort({ claimedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()
  ]);
  const customers = await Customer.find({
    _id: { $in: usage.map(item => item.customerId) }
  }).select("fullName email phone").lean();
  const customerById = new Map<string, { fullName?: string; email?: string; phone?: string }>(
    customers.map((item: any): [string, { fullName?: string; email?: string; phone?: string }] => [
      String(item._id),
      item
    ])
  );
  const items = usage.map(item => {
    const customer = customerById.get(String(item.customerId));
    return {
      customerId: String(item.customerId),
      fullName: customer?.fullName || "Tài khoản không còn tồn tại",
      email: customer?.email || "",
      phone: customer?.phone || "",
      claimedAt: item.claimedAt,
      usedCount: Number(item.usedCount) || 0,
      reservedCount: Number(item.reservedCount) || 0,
      updatedAt: item.updatedAt || item.claimedAt
    };
  });

  if(req.query.format === "csv") {
    const csvCell = (input: unknown) => {
      const value = String(input ?? "");
      const firstCharacter = value.charAt(0);
      const unsafe = ["=", "+", "-", "@"].includes(firstCharacter) ||
        value.charCodeAt(0) === 9 || value.charCodeAt(0) === 13;
      const safe = unsafe ? "'" + value : value;
      return '"' + safe.replace(/"/g, '""') + '"';
    };
    const rows = [
      ["Họ tên", "Email", "Điện thoại", "Đã nhận lúc", "Lượt đã dùng", "Đang giữ", "Cập nhật gần nhất"],
      ...items.map(item => [
        item.fullName,
        item.email,
        item.phone,
        new Date(item.claimedAt).toISOString(),
        item.usedCount,
        item.reservedCount,
        new Date(item.updatedAt).toISOString()
      ])
    ];
    res.set("Content-Type", "text/csv; charset=utf-8");
    res.set("Content-Disposition", 'attachment; filename="voucher-' + coupon.code + '-claims.csv"');
    res.set("X-Total-Claims", String(total));
    return res.send("\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n"));
  }

  res.json({
    code: "success",
    data: {
      coupon: {
        id: String(coupon._id),
        code: coupon.code,
        claimLimit: coupon.claimLimit || 0,
        claimedCount: coupon.claimedCount || 0,
        usageLimit: coupon.usageLimit || 0,
        usedCount: coupon.usedCount || 0,
        reservedCount: coupon.reservedCount || 0
      },
      items,
      total,
      page,
      limit,
      pageCount: Math.max(1, Math.ceil(total / limit))
    }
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
  const current = await Coupon.findById(req.params.id).select("status");
  if(!current) {
    return res.status(404)
      .json({
        code: "error",
        message: "Không tìm thấy mã giảm giá."
      });
  }
  const updated = await Coupon.findOneAndUpdate({
    _id: req.params.id
  }, {
    $set: pick(req.body, ["status"])
  }, { new: true }).select("status");
  if(!updated) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy mã giảm giá." });
  }
  await operations.auditChange({
    action: "coupon.status-changed",
    actor: req.account.id,
    entityType: "coupon",
    entityId: updated.id,
    before: { status: current.status },
    after: { status: updated.status }
  });
  res.json({
    code: "success",
    message: "Đã cập nhật."
  });
};
