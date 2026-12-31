export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");
const Joi = require("joi");
const mongoose = require("mongoose");
const moment = require("moment");
const Waitlist = require("../../models/tour-waitlist.model");
const Tour = require("../../models/tour.model");
const Departure = require("../../models/departure.model");
const tourHelper = require("../../helpers/tour.helper");
const waitlistHelper = require("../../helpers/waitlist.helper");

const dto = item => ({
  id: String(item._id),
  tourName: item.tourNameSnapshot,
  departureDate: item.departureDateSnapshot || null,
  partySize: item.partySize,
  status: item.status,
  contactedAt: item.contactedAt || null,
  bookedAt: item.bookedAt || null,
  offeredAt: item.offeredAt || null,
  offerExpiresAt: item.offerExpiresAt || null,
  offerUnitPrice: item.offerUnitPrice || 0,
  resultOrderId: item.resultOrderId || "",
  version: item.version || 0,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt
});

module.exports.get = defineHandler(async (req, res) => {
  await waitlistHelper.processExpiredOffers();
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
    locationFrom: Joi.string().hex().length(24),
    partySize: Joi.number().integer().min(1).max(99).required()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin đăng ký chờ chỗ không hợp lệ.");

  const tour = await Tour.findOne({
    ...await tourHelper.visibleFilter(),
    _id: value.tourId
  }).select("name managedDepartures departureDate stockAdult stockChildren stockBaby locations");
  if(!tour) return fail(res, "Không tìm thấy tour đang mở bán.", 404);
  const locationFrom = value.locationFrom || String(tour.locations?.[0] || "");
  if(!locationFrom || !(tour.locations || []).some(location => String(location) === locationFrom)) {
    return fail(res, "Điểm khởi hành không hợp lệ.");
  }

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
  const available = Number(inventory.stockAdult || 0);
  if(available >= value.partySize) {
    return fail(res, "Lịch này hiện vẫn đủ chỗ cho số khách đã chọn.", 409);
  }

  const customer = res.locals.customer;
  const active = await Waitlist.exists({
    customerId: String(customer.id),
    tourId: tour.id,
    departureId: value.departureId || "",
    status: { $in: ["waiting", "offered", "confirming", "contacted"] },
    isDemo: { $ne: true }
  });
  if(active) return fail(res, "Bạn đã có hồ sơ chờ hoặc giữ chỗ cho lịch này.", 409);
  try {
    const item = await Waitlist.create({
      customerId: String(customer.id),
      tourId: tour.id,
      departureId: value.departureId || "",
      locationFrom,
      tourNameSnapshot: tour.name,
      departureDateSnapshot: departure?.departureDate || tour.departureDate || null,
      customerNameSnapshot: customer.fullName,
      customerEmailSnapshot: customer.email,
      customerPhoneSnapshot: customer.phone || "",
      activeKey: customer.id + ":" + tour.id + ":" + (value.departureId || ""),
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
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      const current = await Waitlist.findOne({
        _id: req.params.id,
        customerId: String(res.locals.customer.id),
        isDemo: { $ne: true },
        version: value.version
      }).session(session);
      if(!current) return;
      if(current.status === "offered") {
        updated = await waitlistHelper.closeOffer(current, "cancelled", res.locals.customer.id, session);
        return;
      }
      if(!["waiting", "contacted"].includes(current.status)) return;
      updated = await Waitlist.findOneAndUpdate({ _id: current.id, status: current.status, version: value.version }, {
        $set: { status: "cancelled" },
        $unset: { activeKey: "" },
        $inc: { version: 1 },
        $push: { history: { status: "cancelled", actor: String(res.locals.customer.id), at: new Date() } }
      }, { new: true, session });
    });
  } finally {
    await session.endSession();
  }
  if(!updated) return fail(res, "Hồ sơ vừa thay đổi hoặc không còn chờ xử lý.", 409);
  res.json({ code: "success", data: dto(updated) });
});

module.exports.confirm = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "Hồ sơ chờ không hợp lệ.", 400);
  const { error, value } = Joi.object({ version: Joi.number().integer().min(0).required() }).validate(req.body);
  if(error) return fail(res, "Phiên bản hồ sơ không hợp lệ.");
  await waitlistHelper.processExpiredOffers();
  const customer = res.locals.customer;
  const current = await Waitlist.findOne({
    _id: req.params.id,
    customerId: String(customer.id),
    isDemo: { $ne: true }
  });
  if(!current) return fail(res, "Không tìm thấy hồ sơ chờ.", 404);
  const requestKey = "waitlist:" + String(current.id);
  const Order = require("../../models/order.model");
  const existing = await Order.findOne({ bookingRequestKey: requestKey }).select("_id code total status");
  if(existing) {
    await Waitlist.updateOne({ _id: current.id, status: { $in: ["offered", "confirming"] } }, {
      $set: { status: "booked", bookedAt: new Date(), resultOrderId: String(existing.id) },
      $unset: { activeKey: "" },
      $inc: { version: 1 },
      $push: { history: { status: "booked", actor: String(customer.id), at: new Date() } }
    });
    return res.json({ code: "success", data: { order: { id: String(existing.id), code: existing.code, total: existing.total }, idempotent: true } });
  }
  if(current.version !== value.version) return fail(res, "Hồ sơ vừa thay đổi. Vui lòng tải lại.", 409);
  if(current.status === "offered" && current.offerExpiresAt <= new Date()) {
    await waitlistHelper.processExpiredOffers();
    return fail(res, "Thời gian giữ chỗ đã kết thúc.", 409);
  }
  if(!["offered", "confirming"].includes(current.status)) return fail(res, "Hồ sơ chưa có chỗ được giữ để xác nhận.", 409);
  let confirmingVersion = current.version;
  if(current.status === "offered") {
    const confirming = await Waitlist.findOneAndUpdate({
      _id: current.id,
      customerId: String(customer.id),
      status: "offered",
      version: value.version,
      offerExpiresAt: { $gt: new Date() }
    }, {
      $set: { status: "confirming" },
      $inc: { version: 1 },
      $push: { history: { status: "confirming", actor: String(customer.id), at: new Date() } }
    }, { new: true });
    if(!confirming) return fail(res, "Hồ sơ vừa thay đổi. Vui lòng tải lại.", 409);
    confirmingVersion = confirming.version;
  }
  let order;
  try {
    order = await require("../../helpers/booking.helper").create({
      fullName: customer.fullName || current.customerNameSnapshot,
      phone: customer.phone || current.customerPhoneSnapshot,
      email: customer.email,
      paymentMethod: "money",
      note: "Đơn xác nhận từ danh sách chờ.",
      items: [{
        tourId: String(current.tourId),
        ...(current.departureId ? { departureId: current.departureId } : {}),
        locationFrom: current.locationFrom,
        quantityAdult: current.partySize,
        quantityChildren: 0,
        quantityBaby: 0
      }]
    }, {
      source: "waitlist",
      createdBy: String(customer.id),
      bookingRequestKey: requestKey,
      customerId: String(customer.id),
      customerEmail: customer.email,
      expectedPriceAdult: current.offerUnitPrice,
      reservedInventory: true
    });
  } catch(error) {
    const existingOrder = await Order.findOne({ bookingRequestKey: requestKey }).select("_id code total status");
    if(existingOrder) order = existingOrder;
    else {
      const latest = await Waitlist.findById(current.id);
      if(latest?.status === "confirming" && /giá tour đã thay đổi/i.test((error as Error).message || "")) {
        await mongoose.connection.transaction(async session => {
          const fresh = await Waitlist.findOne({
            _id: current.id,
            status: "confirming"
          }).session(session);
          if(fresh) await waitlistHelper.closeOffer(fresh, "expired", "system", session);
        });
      } else if(latest?.status === "confirming") {
        if(current.offerExpiresAt && current.offerExpiresAt <= new Date()) {
          await waitlistHelper.processExpiredOffers();
        } else {
          await Waitlist.updateOne({ _id: current.id, status: "confirming", version: confirmingVersion }, {
            $set: { status: "offered" },
            $inc: { version: 1 },
            $push: { history: { status: "offered", actor: "system", at: new Date() } }
          });
        }
      }
      return fail(res, (error as Error).message || "Không thể xác nhận chỗ đang giữ.", 409);
    }
  }
  const booked = await Waitlist.findOneAndUpdate({ _id: current.id, status: "confirming" }, {
    $set: { status: "booked", bookedAt: new Date(), resultOrderId: String(order.id) },
    $unset: { activeKey: "" },
    $inc: { version: 1 },
    $push: { history: { status: "booked", actor: String(customer.id), at: new Date() } }
  }, { new: true });
  if(!booked) {
    const after = await Waitlist.findById(current.id);
    if(after?.status === "booked" && after.resultOrderId === String(order.id)) {
      return res.json({ code: "success", data: { order: { id: String(order.id), code: order.code, total: order.total }, idempotent: true } });
    }
    return fail(res, "Đơn đã tạo nhưng hồ sơ chờ cần được đồng bộ lại.", 409);
  }
  res.json({ code: "success", data: { order: { id: String(order.id), code: order.code, total: order.total }, idempotent: false } });
});
