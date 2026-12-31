export {};
const { defineHandler, fail, ok } = require("../../helpers/controller.helper");

const Joi = require("joi");
const mongoose = require("mongoose");
const Partner = require("../../models/partner.model");
const PartnerService = require("../../models/partner-service.model");
const PartnerContract = require("../../models/partner-contract.model");
const Expense = require("../../models/tour-expense.model");
const Assignment = require("../../models/partner-assignment.model");
const Tour = require("../../models/tour.model");
const Departure = require("../../models/departure.model");
const DepartureOperations = require("../../models/departure-operations.model");
const Order = require("../../models/order.model");
const LoyaltyPolicy = require("../../models/loyalty-policy.model");
const Voucher = require("../../models/customer-voucher.model");
const Customer = require("../../models/customer-account.model");
const loyalty = require("../../helpers/loyalty.helper");
const finance = require("../../helpers/finance.helper");
const { contextDto } = require("../../src/helpers/dto");
const operations = require("../../helpers/operations.helper");

const validId = id => typeof id === "string" && mongoose.isValidObjectId(id);
const text = (max, required = false) => {
  const schema = Joi.string().trim().max(max);
  return required ? schema.required() : schema.allow("").default("");
};
const partnerSchema = Joi.object({
  type: Joi.string().valid("supplier", "hotel", "vehicle", "guide").required(),
  accountId: Joi.string().hex().length(24).allow("").default(""),
  name: text(150, true),
  contactName: text(100),
  phone: text(30),
  email: Joi.string().email().max(254).allow("").default(""),
  address: text(300),
  notes: text(2000),
  status: Joi.string().valid("active", "inactive").required()
});
const partnerServiceSchema = Joi.object({
  partnerId: Joi.string().hex().length(24).required(),
  code: Joi.string().trim().uppercase().pattern(/^[A-Z0-9][A-Z0-9._-]{1,39}$/).required(),
  name: text(150, true),
  category: Joi.string().valid("hotel", "vehicle", "restaurant", "guide", "ticket", "insurance", "other").required(),
  unit: Joi.string().valid("person", "room-night", "vehicle-day", "meal", "ticket", "package").required(),
  unitPrice: Joi.number().integer().min(0).max(1000000000000).required(),
  capacity: Joi.number().integer().min(0).max(1000000).default(0),
  validFrom: Joi.date().iso().required(),
  validUntil: Joi.date().iso().required(),
  cancellationPolicy: text(2000),
  notes: text(2000),
  status: Joi.string().valid("active", "inactive").required()
});
const partnerContractSchema = Joi.object({
  partnerId: Joi.string().hex().length(24).required(),
  contractNo: Joi.string().trim().uppercase().min(3).max(50).pattern(/^[A-Z0-9][A-Z0-9._/-]*$/).required(),
  title: text(160, true),
  signedAt: Joi.date().iso().allow("", null).default(null),
  validFrom: Joi.date().iso().required(),
  validUntil: Joi.date().iso().required(),
  paymentTerms: text(2000),
  cancellationTerms: text(2000),
  notes: text(2000),
  status: Joi.string().valid("draft", "active", "terminated").required()
});
const expenseSchema = Joi.object({
  tourId: Joi.string().hex().length(24).required(),
  departureId: Joi.string().hex().length(24).allow("").default(""),
  partnerId: Joi.string().hex().length(24).allow("").default(""),
  sourceServiceId: Joi.string().hex().length(24).allow("").default(""),
  sourceServiceSnapshot: Joi.any().allow(null),
  quantity: Joi.number().integer().min(0).max(1000000).default(0),
  title: text(150, true),
  planned: Joi.number().integer().min(0).max(1000000000000).required(),
  actual: Joi.number().integer().min(0).max(1000000000000).required(),
  incurredAt: Joi.date().iso().required(),
  notes: text(2000)
});

const dateKey = value => new Date(value).toISOString().slice(0, 10);

const validateExpense = async (body, current = null) => {
  const { error, value } = expenseSchema.validate(body);
  if(error || !await Tour.exists({ _id: value.tourId, deleted: false })) {
    throw new Error("Thông tin chi phí hoặc tour không hợp lệ.");
  }
  if(value.departureId && !await Departure.exists({ _id: value.departureId, tourId: value.tourId })) {
    throw new Error("Lịch khởi hành không thuộc tour.");
  }
  if(value.sourceServiceId) {
    if(!value.departureId) {
      throw new Error("Cần chọn lịch khởi hành để áp dụng bảng giá nhà cung cấp.");
    }
    if(value.quantity < 1) {
      throw new Error("Số lượng theo bảng giá phải lớn hơn 0.");
    }
    const departure = await Departure.findOne({ _id: value.departureId, tourId: value.tourId }).select("departureDate");
    if(!departure) {
      throw new Error("Không tìm thấy lịch khởi hành thuộc tour.");
    }
    const sameService = current && String(current.sourceServiceId || "") === value.sourceServiceId && current.sourceServiceSnapshot;
    let snapshot;
    let servicePartnerId;
    if(sameService) {
      snapshot = current.sourceServiceSnapshot.toObject
        ? current.sourceServiceSnapshot.toObject()
        : current.sourceServiceSnapshot;
      servicePartnerId = String(current.partnerId || "");
      if(dateKey(departure.departureDate) < dateKey(snapshot.validFrom) ||
        dateKey(departure.departureDate) > dateKey(snapshot.validUntil)) {
        throw new Error("Lịch khởi hành nằm ngoài thời hạn của bảng giá đã chốt.");
      }
    } else {
      const service = await PartnerService.findOne({
        _id: value.sourceServiceId,
        deleted: false,
        status: "active"
      });
      if(!service) {
        throw new Error("Bảng giá không tồn tại hoặc đã tạm dừng.");
      }
      const partner = await Partner.findOne({
        _id: service.partnerId,
        deleted: false,
        status: "active"
      }).select("name");
      if(!partner) {
        throw new Error("Nhà cung cấp trong bảng giá không còn hoạt động.");
      }
      if(dateKey(departure.departureDate) < dateKey(service.validFrom) ||
        dateKey(departure.departureDate) > dateKey(service.validUntil)) {
        throw new Error("Lịch khởi hành nằm ngoài thời hạn áp dụng của bảng giá.");
      }
      snapshot = {
        partnerName: partner.name,
        code: service.code,
        name: service.name,
        unit: service.unit,
        unitPrice: service.unitPrice,
        capacity: service.capacity || 0,
        validFrom: service.validFrom,
        validUntil: service.validUntil
      };
      servicePartnerId = String(service.partnerId);
    }
    if(value.partnerId && value.partnerId !== servicePartnerId) {
      throw new Error("Nhà cung cấp không khớp với bảng giá đã chọn.");
    }
    if(snapshot.capacity > 0 && value.quantity > snapshot.capacity) {
      throw new Error("Số lượng vượt giới hạn của bảng giá nhà cung cấp.");
    }
    const planned = value.quantity * snapshot.unitPrice;
    if(!Number.isSafeInteger(planned) || planned > 1000000000000) {
      throw new Error("Tổng dự toán vượt giới hạn cho phép.");
    }
    value.partnerId = servicePartnerId;
    value.planned = planned;
    value.sourceServiceSnapshot = snapshot;
  } else {
    value.sourceServiceId = "";
    value.quantity = 0;
    value.sourceServiceSnapshot = null;
  }
  if(value.departureId && await DepartureOperations.exists({ departureId: value.departureId, "settlement.status": "confirmed" })) {
    throw new Error("Chuyến đã quyết toán; không thể thêm hoặc sửa chi phí.");
  }
  const keepsDeletedSupplierSnapshot = current && value.sourceServiceId &&
    String(current.sourceServiceId || "") === value.sourceServiceId && current.sourceServiceSnapshot;
  if(value.partnerId && !keepsDeletedSupplierSnapshot &&
    !await Partner.exists({ _id: value.partnerId, deleted: false })) {
    throw new Error("Không tìm thấy đối tác.");
  }
  return value;
};

const touchExpenseRevisions = async (departureIds, session) => {
  const ids = [...new Set(departureIds.filter(Boolean).map(String))];
  for(const id of ids) {
    const operation = await DepartureOperations.findOne({ departureId: id }).select("settlement.status").session(session);
    if(operation?.settlement?.status === "confirmed") {
      throw new Error("Chuyến đã quyết toán; không thể thêm, sửa hoặc xóa chi phí.");
    }
    const result = await Departure.updateOne({ _id: id }, { $inc: { expenseRevision: 1 } }, { session });
    if(!result.matchedCount) throw new Error("Không tìm thấy lịch khởi hành.");
  }
};

const assignmentSchema = Joi.object({
  tourId: Joi.string().hex().length(24).required(),
  departureId: Joi.string().hex().length(24).allow("").default(""),
  partnerId: Joi.string().hex().length(24).required(),
  service: text(150, true),
  serviceDate: Joi.date().iso().required(),
  status: Joi.string().valid("pending", "confirmed", "cancelled").required(),
  notes: text(2000)
});

const validateAssignment = async body => {
  const { error, value } = assignmentSchema.validate(body);
  if(error || !await Tour.exists({ _id: value.tourId, deleted: false }) ||
    !await Partner.exists({ _id: value.partnerId, deleted: false, status: "active" })) {
    throw new Error("Tour hoặc đối tác không hợp lệ.");
  }
  if(value.departureId && !await Departure.exists({ _id: value.departureId, tourId: value.tourId })) {
    throw new Error("Lịch khởi hành không thuộc tour.");
  }
  return value;
};

// Công nợ khách hàng chỉ tính trên đơn còn hiệu lực, còn số dư phải thu.
const receivableBase = () => {
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 86400000);
  return [
    { $match: { deleted: false, status: { $ne: "cancel" }, paymentStatus: { $ne: "paid" } } },
    {
      $addFields: {
        balance: {
          $max: [
            0,
            {
              $subtract: [
                { $ifNull: ["$total", 0] },
                { $ifNull: ["$paidAmount", 0] }
              ]
            }
          ]
        },
        overdue: {
          $and: [
            { $ne: [{ $ifNull: ["$balanceDueAt", null] }, null] },
            { $lt: ["$balanceDueAt", now] }
          ]
        },
        dueSoon: {
          $and: [
            { $ne: [{ $ifNull: ["$balanceDueAt", null] }, null] },
            { $gte: ["$balanceDueAt", now] },
            { $lte: ["$balanceDueAt", nextWeek] }
          ]
        }
      }
    },
    { $match: { balance: { $gt: 0 } } }
  ];
};

const receivableFilters = (filter, search) => {
  const stages = [];
  if(filter === "overdue") stages.push({ $match: { overdue: true } });
  if(filter === "due-soon") stages.push({ $match: { dueSoon: true } });
  if(filter === "unpaid") stages.push({ $match: { $or: [{ paidAmount: { $exists: false } }, { paidAmount: 0 }] } });
  if(filter === "partial") stages.push({ $match: { paidAmount: { $gt: 0 } } });
  if(search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escaped, "i");
    stages.push({ $match: { $or: [{ code: pattern }, { fullName: pattern }, { phone: pattern }] } });
  }
  return stages;
};

const receivableQuery = req => {
  const page = Number(req.query.page || 1);
  const filter = String(req.query.filter || "all");
  const search = String(req.query.q || "").trim();
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000 ||
    !["all", "overdue", "due-soon", "unpaid", "partial"].includes(filter) || search.length > 100) {
    return null;
  }
  return { page, filter, search };
};

module.exports.middleware1 = defineHandler((req, res, next) => {
  if(!req.permissions.includes("business-manage") && !req.permissions.includes("setting-manage")) {
    return res.status(403).json({ code: "error", message: "Bạn không có quyền quản lý kinh doanh." });
  }
  next();
});

module.exports.getLoyalty = defineHandler(async (req, res) => {
  const [policy, vouchers] = await Promise.all([
    loyalty.getPolicy(),
    Voucher.find({}).sort({ createdAt: -1, _id: -1 }).limit(500).lean()
  ]);
  const customerIds = [...new Set(vouchers.map(item => item.customerId).filter(Boolean))];
  const customers = await Customer.find({ _id: { $in: customerIds } }).select("fullName email").lean();
  const customerById = new Map<string, { fullName?: string; email?: string }>();
  for(const item of customers as Array<{ _id: unknown; fullName?: string; email?: string }>) {
    customerById.set(String(item._id), item);
  }
  const now = new Date();
  const rows = vouchers.map(item => {
    const customer = customerById.get(String(item.customerId));
    const status = item.usedOrderId ? "used"
      : item.reservedOrderId ? "reserved"
      : item.expiresAt <= now ? "expired" : "available";
    return {
      ...item,
      id: String(item._id),
      customerName: customer?.fullName || "Khách hàng",
      customerEmail: customer?.email || "",
      status
    };
  });
  const stats = {
    total: rows.length,
    available: rows.filter(item => item.status === "available").length,
    reserved: rows.filter(item => item.status === "reserved").length,
    used: rows.filter(item => item.status === "used").length,
    expired: rows.filter(item => item.status === "expired").length
  };
  ok(res, { ...contextDto(res.locals), policy, vouchers: rows, stats });
});

module.exports.patchLoyalty = defineHandler(async (req, res) => {
  const tierKeys = ["member", "silver", "gold", "platinum", "diamond"];
  const benefitSchema = Joi.object({
    key: Joi.string().trim().pattern(/^[a-zA-Z0-9-]{1,40}$/).required(),
    label: Joi.string().trim().min(1).max(120).required(),
    financial: Joi.boolean().required(),
    active: Joi.boolean().required()
  });
  const tierSchema = Joi.object({
    key: Joi.string().valid(...tierKeys).required(),
    name: Joi.string().trim().min(1).max(40).required(),
    minSpend: Joi.number().integer().min(0).max(1000000000000).required(),
    multiplier: Joi.number().min(1).max(10).required(),
    benefits: Joi.array().items(benefitSchema).max(10).unique("key").required()
  });
  const schema = Joi.object({
    active: Joi.boolean().required(),
    pointsPerVnd: Joi.number().integer().min(1000).max(100000000).required(),
    redemptionPoints: Joi.number().integer().min(10).max(100000).required(),
    voucherPercent: Joi.number().integer().min(1).max(50).required(),
    voucherMaxDiscount: Joi.number().integer().min(10000).max(100000000).required(),
    voucherValidityDays: Joi.number().integer().min(1).max(365).required(),
    tiers: Joi.array().items(tierSchema).length(5).unique("key").custom((tiers, helpers) => {
      const tierList = tiers as Array<{ key: string; minSpend: number }>;
      const byKey = new Map(tierList.map(tier => [tier.key, tier]));
      if(tierKeys.some(key => !byKey.has(key))) return helpers.error("any.invalid");
      const ordered = tierKeys.map(key => byKey.get(key));
      if(ordered[0].minSpend !== 0) return helpers.error("any.invalid");
      for(let index = 1; index < ordered.length; index++) {
        if(ordered[index].minSpend <= ordered[index - 1].minSpend) return helpers.error("any.invalid");
      }
      return tiers;
    }).optional()
  });
  const { error, value } = schema.validate(req.body, { abortEarly: false });
  if(error) return fail(res, "Cấu hình điểm thưởng hoặc voucher không hợp lệ.");

  try {
    const policy = await mongoose.connection.transaction(async session => {
      const current = await loyalty.getPolicy(session);
      const rate = current.active ? current.pointsPerVnd : 0;
      // Cố định chính sách của các đơn đã hoàn tất trước khi đổi cấu hình.
      await Order.updateMany({
        paymentStatus: "paid",
        status: "done",
        deleted: false,
        rewardPointsPerVnd: { $exists: false }
      }, { $set: { rewardPointsPerVnd: rate, rewardMultiplier: 1 } }, { session });

      const policyValue = { ...value, tiers: value.tiers || current.tiers };

      const next = {
        ...policyValue,
        history: [
          ...(current.history || []),
          { actor: req.account.id, changedAt: new Date(), from: {
            active: current.active,
            pointsPerVnd: current.pointsPerVnd,
            redemptionPoints: current.redemptionPoints,
            voucherPercent: current.voucherPercent,
            voucherMaxDiscount: current.voucherMaxDiscount,
            voucherValidityDays: current.voucherValidityDays,
            tiers: current.tiers
          }, to: policyValue }
        ].slice(-100)
      };
      return LoyaltyPolicy.findOneAndUpdate(
        { key: "default" },
        { $set: next, $setOnInsert: { key: "default" } },
        { upsert: true, new: true, runValidators: true, session }
      );
    });
    await operations.audit("loyalty.policy.updated", req.account.id, policy.id);
    ok(res, { policy });
  } catch(error) {
    return fail(res, "Không lưu được cấu hình điểm thưởng. Vui lòng thử lại.");
  }
});

module.exports.getList = defineHandler(async (req, res) => {
  const [partners, services, contracts, expenses, tours, departures, assignments] = await Promise.all([
    Partner.find({ deleted: false }).sort({ name: 1 }),
    PartnerService.find({ deleted: false }).sort({ partnerId: 1, name: 1, validFrom: -1 }).limit(1000),
    PartnerContract.find({ deleted: false }).sort({ validUntil: 1, contractNo: 1 }).limit(1000),
    Expense.find({ deleted: false }).sort({ incurredAt: -1 }).limit(1000),
    Tour.find({ deleted: false }).select("name").sort({ name: 1 }),
    Departure.find({}).select("tourId departureDate").sort({ departureDate: -1 }),
    Assignment.find({ deleted: false }).sort({ serviceDate: -1 })
  ]);
  ok(res, { ...contextDto(res.locals), partners, services, contracts, expenses, tours, departures, assignments });
});

module.exports.postPartners = defineHandler(async (req, res) => {
  const { error, value } = partnerSchema.validate(req.body);
  if(error) {
    return fail(res, "Thông tin đối tác không hợp lệ.");
  }
  const partner = await Partner.create(value);
  await operations.audit("partner.created", req.account.id, partner.id);
  ok(res, partner);
});

module.exports.patchPartnersById = defineHandler(async (req, res) => {
  const { error, value } = partnerSchema.validate(req.body);
  if(error || !validId(req.params.id)) {
    return fail(res, "Thông tin đối tác không hợp lệ.");
  }
  const partner = await Partner.findOneAndUpdate({ _id: req.params.id, deleted: false }, value, { new: true });
  if(!partner) {
    return fail(res, "Không tìm thấy đối tác.", 404);
  }
  await operations.audit("partner.updated", req.account.id, partner.id);
  ok(res, partner);
});

module.exports.deletePartnersById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  const outstanding = await require("../../models/partner-payable.model").exists({
    partnerId: req.params.id, $expr: { $lt: ["$paid", "$amount"] }
  });
  if(outstanding) return fail(res, "Đối tác còn công nợ chưa thanh toán.", 409);
  if(await Assignment.exists({ partnerId: req.params.id, deleted: false, status: { $ne: "cancelled" } })) {
    return fail(res, "Đối tác còn phân công dịch vụ. Hãy hủy phân công trước.", 409);
  }
  const partner = await Partner.findOneAndUpdate({ _id: req.params.id, deleted: false }, { deleted: true }, { new: true });
  if(!partner) {
    return fail(res, "Không tìm thấy đối tác.", 404);
  }
  await operations.audit("partner.deleted", req.account.id, partner.id);
  ok(res);
});

const validateDateRange = value => {
  if(new Date(value.validFrom) > new Date(value.validUntil)) {
    throw new Error("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.");
  }
};
const conflictError = message => Object.assign(new Error(message), { status: 409 });

const validatePartnerService = async (body, id = "") => {
  const { error, value } = partnerServiceSchema.validate(body);
  if(error) throw new Error("Thông tin dịch vụ hoặc bảng giá không hợp lệ.");
  validateDateRange(value);
  const partner = await Partner.findOne({ _id: value.partnerId, deleted: false, status: "active" }).select("type");
  if(!partner) throw new Error("Nhà cung cấp không tồn tại hoặc đang tạm dừng.");
  const compatibleType = partner.type === "supplier" || partner.type === value.category;
  if(!compatibleType) throw new Error("Loại dịch vụ không phù hợp với loại đối tác.");
  const duplicate = await PartnerService.exists({
    partnerId: value.partnerId,
    code: value.code,
    deleted: false,
    ...(id ? { _id: { $ne: id } } : {})
  });
  if(duplicate) throw conflictError("Mã dịch vụ đã được dùng cho nhà cung cấp này.");
  return value;
};

const validatePartnerContract = async (body, id = "") => {
  const { error, value } = partnerContractSchema.validate(body);
  if(error) throw new Error("Thông tin hợp đồng nhà cung cấp không hợp lệ.");
  if(value.signedAt === "") value.signedAt = null;
  validateDateRange(value);
  if(!await Partner.exists({ _id: value.partnerId, deleted: false })) {
    throw new Error("Không tìm thấy nhà cung cấp.");
  }
  if(value.status === "active" && !value.signedAt) {
    throw new Error("Hợp đồng đang hiệu lực cần có ngày ký.");
  }
  const duplicate = await PartnerContract.exists({
    contractNo: value.contractNo,
    deleted: false,
    ...(id ? { _id: { $ne: id } } : {})
  });
  if(duplicate) throw conflictError("Số hợp đồng đã tồn tại.");
  return value;
};

module.exports.postPartnerServices = defineHandler(async (req, res) => {
  try {
    const value = await validatePartnerService(req.body);
    const service = await PartnerService.create({ ...value, createdBy: req.account.id });
    await operations.audit("partner-service.created", req.account.id, service.id);
    ok(res, service);
  } catch(error) {
    return fail(res, error.message, error.status || (error.code === 11000 ? 409 : 400));
  }
});

module.exports.patchPartnerServicesById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID dịch vụ không hợp lệ.");
  try {
    const value = await validatePartnerService(req.body, req.params.id);
    const service = await PartnerService.findOneAndUpdate(
      { _id: req.params.id, deleted: false },
      { ...value, updatedBy: req.account.id },
      { new: true, runValidators: true }
    );
    if(!service) return fail(res, "Không tìm thấy dịch vụ.", 404);
    await operations.audit("partner-service.updated", req.account.id, service.id);
    ok(res, service);
  } catch(error) {
    return fail(res, error.message, error.status || (error.code === 11000 ? 409 : 400));
  }
});

module.exports.deletePartnerServicesById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID dịch vụ không hợp lệ.");
  const service = await PartnerService.findOneAndUpdate(
    { _id: req.params.id, deleted: false },
    { deleted: true, status: "inactive", updatedBy: req.account.id },
    { new: true }
  );
  if(!service) return fail(res, "Không tìm thấy dịch vụ.", 404);
  await operations.audit("partner-service.deleted", req.account.id, service.id);
  ok(res);
});

module.exports.postPartnerContracts = defineHandler(async (req, res) => {
  try {
    const value = await validatePartnerContract(req.body);
    const contract = await PartnerContract.create({ ...value, createdBy: req.account.id });
    await operations.audit("partner-contract.created", req.account.id, contract.id);
    ok(res, contract);
  } catch(error) {
    return fail(res, error.message, error.status || (error.code === 11000 ? 409 : 400));
  }
});

module.exports.patchPartnerContractsById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID hợp đồng không hợp lệ.");
  try {
    const value = await validatePartnerContract(req.body, req.params.id);
    const contract = await PartnerContract.findOneAndUpdate(
      { _id: req.params.id, deleted: false },
      { ...value, updatedBy: req.account.id },
      { new: true, runValidators: true }
    );
    if(!contract) return fail(res, "Không tìm thấy hợp đồng.", 404);
    await operations.audit("partner-contract.updated", req.account.id, contract.id);
    ok(res, contract);
  } catch(error) {
    return fail(res, error.message, error.status || (error.code === 11000 ? 409 : 400));
  }
});

module.exports.deletePartnerContractsById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) return fail(res, "ID hợp đồng không hợp lệ.");
  const contract = await PartnerContract.findOneAndUpdate(
    { _id: req.params.id, deleted: false },
    { deleted: true, status: "terminated", updatedBy: req.account.id },
    { new: true }
  );
  if(!contract) return fail(res, "Không tìm thấy hợp đồng.", 404);
  await operations.audit("partner-contract.deleted", req.account.id, contract.id);
  ok(res);
});

module.exports.postExpenses = defineHandler(async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const value = await validateExpense(req.body);
    let expense;
    await session.withTransaction(async () => {
      await touchExpenseRevisions([value.departureId], session);
      [expense] = await Expense.create([value], { session });
      await operations.audit("expense.created", req.account.id, expense.id, "", session);
    });
    ok(res, expense);
  } catch(error) {
    fail(res, error.message);
  } finally {
    await session.endSession();
  }
});

module.exports.patchExpensesById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  const session = await mongoose.startSession();
  try {
    let expense;
    await session.withTransaction(async () => {
      const current = await Expense.findOne({ _id: req.params.id, deleted: false }).session(session);
      if(!current) throw Object.assign(new Error("Không tìm thấy chi phí."), { status: 404 });
      const value = await validateExpense(req.body, current);
      if(current.payableId && (
        String(current.tourId) !== value.tourId ||
        String(current.departureId || "") !== value.departureId ||
        String(current.partnerId || "") !== value.partnerId ||
        current.title !== value.title ||
        current.actual !== value.actual ||
        new Date(current.incurredAt).getTime() !== new Date(value.incurredAt).getTime()
      )) {
        throw Object.assign(new Error("Chi phí đã liên kết công nợ; không thể đổi tour, lịch, nhà cung cấp, số thực chi hoặc ngày ghi nhận."), { status: 409 });
      }
      await touchExpenseRevisions([current.departureId, value.departureId], session);
      expense = await Expense.findOneAndUpdate({ _id: req.params.id, deleted: false }, value, { new: true, session });
      if(!expense) throw Object.assign(new Error("Không tìm thấy chi phí."), { status: 404 });
      await operations.audit("expense.updated", req.account.id, expense.id, "", session);
    });
    if(!expense) {
      return fail(res, "Không tìm thấy chi phí.", 404);
    }
    ok(res, expense);
  } catch(error) {
    fail(res, error.message, error.status || 400);
  } finally {
    await session.endSession();
  }
});

module.exports.deleteExpensesById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  const session = await mongoose.startSession();
  try {
    let expense;
    await session.withTransaction(async () => {
      const current = await Expense.findOne({ _id: req.params.id, deleted: false }).session(session);
      if(!current) throw Object.assign(new Error("Không tìm thấy chi phí."), { status: 404 });
      if(current.payableId) {
        throw Object.assign(new Error("Chi phí đã liên kết công nợ; không thể xóa."), { status: 409 });
      }
      await touchExpenseRevisions([current.departureId], session);
      expense = await Expense.findOneAndUpdate({ _id: req.params.id, deleted: false }, { deleted: true }, { new: true, session });
      await operations.audit("expense.deleted", req.account.id, expense.id, "", session);
    });
    ok(res);
  } catch(error) {
    fail(res, error.message, error.status || 400);
  } finally {
    await session.endSession();
  }
});

module.exports.postAssignments = defineHandler(async (req, res) => {
  try {
    const assignment = await Assignment.create(await validateAssignment(req.body));
    await operations.audit("assignment.created", req.account.id, assignment.id);
    ok(res, assignment);
  } catch(error) {
    fail(res, error.message);
  }
});

module.exports.patchAssignmentsById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  try {
    const value = await validateAssignment(req.body);
    const assignment = await Assignment.findOneAndUpdate(
      { _id: req.params.id, deleted: false }, value, { new: true }
    );
    if(!assignment) {
      return fail(res, "Không tìm thấy phân công.", 404);
    }
    await operations.audit("assignment.updated", req.account.id, assignment.id);
    ok(res, assignment);
  } catch(error) {
    fail(res, error.message);
  }
});

module.exports.deleteAssignmentsById = defineHandler(async (req, res) => {
  if(!validId(req.params.id)) {
    return fail(res, "ID không hợp lệ.");
  }
  const assignment = await Assignment.findOneAndUpdate(
    { _id: req.params.id, deleted: false }, { deleted: true }, { new: true }
  );
  if(!assignment) {
    return fail(res, "Không tìm thấy phân công.", 404);
  }
  await operations.audit("assignment.deleted", req.account.id, assignment.id);
  ok(res);
});

module.exports.getReceivables = defineHandler(async (req, res) => {
  const input = receivableQuery(req);
  if(!input) return fail(res, "Bộ lọc công nợ không hợp lệ.");
  const Order = require("../../models/order.model");
  const pageSize = 30;
  const [result] = await Order.aggregate([
    ...receivableBase(),
    { $facet: {
      items: [
        ...receivableFilters(input.filter, input.search),
        { $sort: { balanceDueAt: 1, createdAt: -1 } },
        { $skip: (input.page - 1) * pageSize },
        { $limit: pageSize },
        { $project: {
          code: 1, fullName: 1, phone: 1, total: 1, paidAmount: 1, balance: 1,
          balanceDueAt: 1, paymentPlan: 1, paymentMethod: 1
        } }
      ],
      filteredSummary: [
        ...receivableFilters(input.filter, input.search),
        { $count: "count" }
      ],
      summary: [
        { $group: {
          _id: null,
          count: { $sum: 1 },
          balance: { $sum: "$balance" },
          overdueCount: { $sum: { $cond: ["$overdue", 1, 0] } },
          overdueBalance: { $sum: { $cond: ["$overdue", "$balance", 0] } },
          dueSoonCount: { $sum: { $cond: ["$dueSoon", 1, 0] } },
          dueSoonBalance: { $sum: { $cond: ["$dueSoon", "$balance", 0] } },
          unpaidCount: { $sum: { $cond: [{ $or: [{ $eq: [{ $ifNull: ["$paidAmount", 0] }, 0] }] }, 1, 0] } },
          partialCount: { $sum: { $cond: [{ $gt: [{ $ifNull: ["$paidAmount", 0] }, 0] }, 1, 0] } }
        } }
      ]
    } }
  ]);
  const summary = result?.summary?.[0] || {
    count: 0, balance: 0, overdueCount: 0, overdueBalance: 0,
    dueSoonCount: 0, dueSoonBalance: 0, unpaidCount: 0, partialCount: 0
  };
  const rows = result?.items || [];
  const Payment = require("../../models/payment.model");
  const payments = rows.length ? await Payment.find({ orderId: { $in: rows.map(item => item._id) } })
    .select("orderId provider reference providerTransaction amount status createdAt paidAt")
    .sort({ createdAt: -1 }).lean() : [];
  const byOrder = new Map();
  for(const item of payments) {
    const key = String(item.orderId);
    if(!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key).push({ ...item, id: String(item._id) });
  }
  const filteredCount = result?.filteredSummary?.[0]?.count || 0;
  ok(res, {
    ...summary,
    filteredCount,
    page: input.page,
    pageSize,
    items: rows.map(item => ({
      ...item,
      id: String(item._id),
      payments: byOrder.get(String(item._id)) || []
    }))
  });
});

module.exports.getReceivablesExport = defineHandler(async (req, res) => {
  const input = receivableQuery(req);
  if(!input) return fail(res, "Bộ lọc công nợ không hợp lệ.");
  const Order = require("../../models/order.model");
  const [count] = await Order.aggregate([
    ...receivableBase(),
    ...receivableFilters(input.filter, input.search),
    { $count: "count" }
  ]);
  if((count?.count || 0) > 10000) return fail(res, "Kết quả vượt 10.000 dòng. Hãy lọc theo trạng thái hoặc tìm kiếm rồi xuất lại.", 413);
  const rows = await Order.aggregate([
    ...receivableBase(),
    ...receivableFilters(input.filter, input.search),
    { $sort: { balanceDueAt: 1, createdAt: -1 } },
    { $limit: 10000 },
    { $project: {
      code: 1, fullName: 1, phone: 1, total: 1, paidAmount: 1, balance: 1,
      balanceDueAt: 1, paymentPlan: 1, paymentMethod: 1
    } }
  ]);
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 86400000);
  const label = {
    all: "Tất cả khoản còn thu",
    overdue: "Quá hạn",
    "due-soon": "Sắp đến hạn trong 7 ngày",
    unpaid: "Chưa thu khoản nào",
    partial: "Đã thu một phần"
  }[input.filter];
  const detailRows = rows.map(row => {
    const paidAmount = Number(row.paidAmount || 0);
    const dueAt = row.balanceDueAt ? new Date(row.balanceDueAt) : null;
    const isOverdue = dueAt && dueAt < now;
    const isDueSoon = dueAt && dueAt >= now && dueAt <= nextWeek;
    let status = "Chưa đặt hạn";
    if(isOverdue) status = paidAmount > 0 ? "Quá hạn · đã thu một phần" : "Quá hạn · chưa thu";
    else if(isDueSoon) status = paidAmount > 0 ? "Sắp đến hạn · đã thu một phần" : "Sắp đến hạn · chưa thu";
    else if(paidAmount > 0) status = "Đã thu một phần";
    else if(dueAt) status = "Chưa thu · còn hạn";
    return {
      code: row.code,
      fullName: row.fullName,
      phone: row.phone,
      total: Number(row.total || 0),
      paidAmount,
      balance: Number(row.balance || 0),
      balanceDueAt: dueAt,
      paymentPlan: row.paymentPlan === "deposit" ? "Đặt cọc" : "Thanh toán đủ",
      paymentMethod: row.paymentMethod === "vnpay" ? "VNPay"
        : row.paymentMethod === "zalopay" ? "ZaloPay"
        : row.paymentMethod === "bank" ? "Chuyển khoản"
        : row.paymentMethod === "cash" ? "Tiền mặt" : "Khác",
      status,
      isOverdue: Boolean(isOverdue),
      isDueSoon: Boolean(isDueSoon)
    };
  });
  const sum = key => detailRows.reduce((total, row) => total + row[key], 0);
  const overdueRows = detailRows.filter(row => row.isOverdue);
  const dueSoonRows = detailRows.filter(row => row.isDueSoon);
  const subtitle = "Bộ lọc: " + label + " · Tìm kiếm: " + (input.search || "Toàn bộ") +
    " · Xuất lúc " + new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  const excel = await require("../../helpers/excel-report.helper").createWorkbook({
    sheets: [
      {
        name: "Tổng quan",
        title: "BÁO CÁO CÔNG NỢ KHÁCH HÀNG",
        subtitle,
        columns: [
          { key: "metric", header: "Chỉ tiêu đối soát", type: "text", width: 44 },
          { key: "value", header: "Giá trị", type: "money", width: 26 },
          { key: "count", header: "Số đơn", type: "integer", width: 18 }
        ],
        rows: [
          { metric: "Tổng giá trị đơn hàng", value: sum("total"), count: detailRows.length },
          { metric: "Tổng tiền đã thu", value: sum("paidAmount") },
          { metric: "Tổng còn phải thu", value: sum("balance") },
          { metric: "Khoản quá hạn", value: overdueRows.reduce((total, row) => total + row.balance, 0), count: overdueRows.length },
          { metric: "Khoản sắp đến hạn trong 7 ngày", value: dueSoonRows.reduce((total, row) => total + row.balance, 0), count: dueSoonRows.length }
        ]
      },
      {
        name: "Chi tiết công nợ",
        title: "CHI TIẾT CÔNG NỢ KHÁCH HÀNG",
        subtitle: subtitle + " · " + detailRows.length + " đơn",
        columns: [
          { key: "code", header: "Mã đơn", type: "text", width: 20 },
          { key: "fullName", header: "Khách hàng", type: "text", width: 28 },
          { key: "phone", header: "Điện thoại", type: "text", width: 18 },
          { key: "total", header: "Giá trị đơn (VND)", type: "money", width: 21 },
          { key: "paidAmount", header: "Đã thu (VND)", type: "money", width: 21 },
          { key: "balance", header: "Còn phải thu (VND)", type: "money", width: 23 },
          { key: "balanceDueAt", header: "Hạn thanh toán", type: "date", width: 21 },
          { key: "status", header: "Tình trạng", type: "text", width: 31 },
          { key: "paymentPlan", header: "Kỳ thanh toán", type: "text", width: 18 },
          { key: "paymentMethod", header: "Phương thức", type: "text", width: 20 }
        ],
        rows: detailRows,
        totals: { code: "TỔNG CỘNG", total: sum("total"), paidAmount: sum("paidAmount"), balance: sum("balance") }
      }
    ]
  });
  res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.set("Content-Disposition", 'attachment; filename="bao-cao-cong-no-khach-hang.xlsx"');
  res.send(excel);
});

module.exports.getReport = defineHandler(async (req, res) => {
  const year = new Date().getUTCFullYear();
  const from = new Date(String(req.query.from || year + "-01-01") + "T00:00:00+07:00");
  const to = new Date(String(req.query.to || (year + 1) + "-01-01") + "T00:00:00+07:00");
  if(!Number.isFinite(+from) || !Number.isFinite(+to) || to <= from || +to - +from > 3660 * 86400000) {
    return fail(res, "Khoảng thời gian không hợp lệ.");
  }
  ok(res, await finance.report(from, to));
});

module.exports.getReportExport = defineHandler(async (req, res) => {
  const year = new Date().getUTCFullYear();
  const fromDate = String(req.query.from || year + "-01-01");
  const toDate = String(req.query.to || (year + 1) + "-01-01");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    return fail(res, "Khoảng thời gian không hợp lệ.");
  }
  const from = new Date(fromDate + "T00:00:00+07:00");
  const to = new Date(toDate + "T00:00:00+07:00");
  if(!Number.isFinite(+from) || !Number.isFinite(+to) || to <= from || +to - +from > 3660 * 86400000 ||
    from.toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }) !== fromDate ||
    to.toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }) !== toDate) {
    return fail(res, "Khoảng thời gian không hợp lệ.");
  }

  const report = await finance.report(from, to);
  const exportedAt = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  const subtitle = "Kỳ báo cáo: " + fromDate + " đến trước " + toDate + " · Xuất lúc " + exportedAt;
  const monthlyTotals = report.months.reduce((sum, row) => ({
    orders: sum.orders + Number(row.orders || 0),
    revenue: sum.revenue + Number(row.revenue || 0),
    planned: sum.planned + Number(row.planned || 0),
    actual: sum.actual + Number(row.actual || 0),
    profit: sum.profit + Number(row.profit || 0)
  }), { orders: 0, revenue: 0, planned: 0, actual: 0, profit: 0 });
  const tourTotals = report.tours.reduce((sum, row) => ({
    revenue: sum.revenue + Number(row.revenue || 0),
    planned: sum.planned + Number(row.planned || 0),
    actual: sum.actual + Number(row.actual || 0),
    profit: sum.profit + Number(row.profit || 0)
  }), { revenue: 0, planned: 0, actual: 0, profit: 0 });
  const excel = await require("../../helpers/excel-report.helper").createWorkbook({
    sheets: [
      {
        name: "Tổng quan",
        title: "BÁO CÁO DOANH THU · CHI PHÍ · LỢI NHUẬN",
        subtitle: subtitle + " · " + report.months.length + " tháng · " + report.tours.length + " tour · " + monthlyTotals.orders + " đơn",
        columns: [
          { key: "metric", header: "Chỉ tiêu tài chính", type: "text", width: 42 },
          { key: "value", header: "Giá trị (VND)", type: "money", width: 25 }
        ],
        rows: [
          { metric: "Tổng doanh thu", value: report.totals.revenue },
          { metric: "Tổng chi phí dự toán", value: report.totals.planned },
          { metric: "Tổng chi phí thực tế", value: report.totals.actual },
          { metric: "Lợi nhuận thực tế", value: report.totals.profit }
        ]
      },
      {
        name: "Theo tháng",
        title: "DOANH THU VÀ CHI PHÍ THEO THÁNG",
        subtitle,
        columns: [
          { key: "month", header: "Tháng", type: "text", width: 18 },
          { key: "orders", header: "Số đơn đã thu", type: "integer", width: 18 },
          { key: "revenue", header: "Doanh thu (VND)", type: "money", width: 22 },
          { key: "planned", header: "Chi phí dự toán (VND)", type: "money", width: 24 },
          { key: "actual", header: "Chi phí thực tế (VND)", type: "money", width: 24 },
          { key: "profit", header: "Lợi nhuận (VND)", type: "money", width: 22 }
        ],
        rows: report.months.map(row => ({
          month: row._id,
          orders: Number(row.orders || 0),
          revenue: Number(row.revenue || 0),
          planned: Number(row.planned || 0),
          actual: Number(row.actual || 0),
          profit: Number(row.profit || 0)
        })),
        totals: { month: "TỔNG CỘNG", ...monthlyTotals }
      },
      {
        name: "Theo tour",
        title: "DOANH THU VÀ CHI PHÍ THEO TOUR",
        subtitle,
        columns: [
          { key: "name", header: "Tour", type: "text", width: 42 },
          { key: "revenue", header: "Doanh thu (VND)", type: "money", width: 23 },
          { key: "planned", header: "Chi phí dự toán (VND)", type: "money", width: 25 },
          { key: "actual", header: "Chi phí thực tế (VND)", type: "money", width: 25 },
          { key: "profit", header: "Lợi nhuận (VND)", type: "money", width: 23 }
        ],
        rows: report.tours.map(row => ({
          name: row.name,
          revenue: Number(row.revenue || 0),
          planned: Number(row.planned || 0),
          actual: Number(row.actual || 0),
          profit: Number(row.profit || 0)
        })),
        totals: { name: "TỔNG CỘNG", ...tourTotals }
      }
    ]
  });
  res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.set("Content-Disposition", 'attachment; filename="bao-cao-doanh-thu-chi-phi-' + fromDate + '-den-' + toDate + '.xlsx"');
  res.send(excel);
});

