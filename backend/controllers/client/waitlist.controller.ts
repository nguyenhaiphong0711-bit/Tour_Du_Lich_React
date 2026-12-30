export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");
const Joi = require("joi");
const mongoose = require("mongoose");
const moment = require("moment");
const Waitlist = require("../../models/tour-waitlist.model");
const Tour = require("../../models/tour.model");
const Departure = require("../../models/departure.model");
const tourHelper = require("../../helpers/tour.helper");

const dto = item => ({
  id: String(item._id),
  tourName: item.tourNameSnapshot,
  departureDate: item.departureDateSnapshot || null,
  partySize: item.partySize,
  status: item.status,
  contactedAt: item.contactedAt || null,
  bookedAt: item.bookedAt || null,
  version: item.version || 0,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt
});

module.exports.get = defineHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  if(!Number.isSafeInteger(page) || page < 1 || page > 10000) {
    return fail(res, "Trang danh sách chờ không hợp lệ.");
  }
  const filter = { customerId: String(res.locals.customer.id), isDemo: { $ne: true } };
  const [items, total] = await Promise.all([
    Waitlist.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20).lean(),
    Waitlist.countDocuments(filter)
  ]);
  res.json({ code: "success", data: { items: items.map(dto), total, page, pageSize: 20 } });
});

module.exports.post = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    tourId: Joi.string().hex().length(24).required(),
    departureId: Joi.string().hex().length(24).allow("").default(""),
    partySize: Joi.number().integer().min(1).max(99).required()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin đăng ký chờ chỗ không hợp lệ.");

  const tour = await Tour.findOne({
    ...await tourHelper.visibleFilter(),
    _id: value.tourId
  }).select("name managedDepartures departureDate stockAdult stockChildren stockBaby");
  if(!tour) return fail(res, "Không tìm thấy tour đang mở bán.", 404);

  let departure = null;
  if(tour.managedDepartures) {
    if(!value.departureId) return fail(res, "Chọn lịch khởi hành muốn theo dõi.");
    departure = await Departure.findOne({
      _id: value.departureId,
      tourId: tour.id,
      status: "active",
      departureDate: { $gte: moment().startOf("day").toDate() }
    }).select("departureDate stockAdult stockChildren stockBaby");
    if(!departure) return fail(res, "Lịch khởi hành không còn nhận theo dõi.", 404);
  } else {
    if(value.departureId) return fail(res, "Tour này không dùng lịch khởi hành riêng.");
    if(!tour.departureDate || tour.departureDate < moment().startOf("day").toDate()) {
      return fail(res, "Tour chưa có lịch khởi hành sắp tới.", 409);
    }
  }
  const inventory = departure || tour;
  const available = Number(inventory.stockAdult || 0) +
    Number(inventory.stockChildren || 0) + Number(inventory.stockBaby || 0);
  if(available >= value.partySize) {
    return fail(res, "Lịch này hiện vẫn đủ chỗ cho số khách đã chọn.", 409);
  }

  const customer = res.locals.customer;
  try {
    const item = await Waitlist.create({
      customerId: String(customer.id),
      tourId: tour.id,
      departureId: value.departureId || "",
      tourNameSnapshot: tour.name,
      departureDateSnapshot: departure?.departureDate || tour.departureDate || null,
      customerNameSnapshot: customer.fullName,
      customerEmailSnapshot: customer.email,
      customerPhoneSnapshot: customer.phone || "",
      partySize: value.partySize,
      status: "waiting",
      history: [{ status: "waiting", actor: String(customer.id), at: new Date() }]
    });
    return res.status(201).json({ code: "success", data: dto(item) });
  } catch(error) {
    if((error as { code?: number }).code === 11000) {
      return fail(res, "Bạn đã có hồ sơ chờ cho lịch này.", 409);
    }
    throw error;
  }
});

module.exports.cancel = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "Hồ sơ chờ không hợp lệ.", 400);
  const { error, value } = Joi.object({
    version: Joi.number().integer().min(0).required()
  }).validate(req.body);
  if(error) return fail(res, "Phiên bản hồ sơ không hợp lệ.");
  const updated = await Waitlist.findOneAndUpdate({
    _id: req.params.id,
    customerId: String(res.locals.customer.id),
    isDemo: { $ne: true },
    status: { $in: ["waiting", "contacted"] },
    version: value.version
  }, {
    $set: { status: "cancelled" },
    $inc: { version: 1 },
    $push: { history: { status: "cancelled", actor: String(res.locals.customer.id), at: new Date() } }
  }, { new: true });
  if(!updated) return fail(res, "Hồ sơ vừa thay đổi hoặc không còn chờ xử lý.", 409);
  res.json({ code: "success", data: dto(updated) });
});
