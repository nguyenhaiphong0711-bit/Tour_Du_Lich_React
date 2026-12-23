export {};
const router = require("express").Router();
const mongoose = require("mongoose");
const Order = require("../../models/order.model");
const Tour = require("../../models/tour.model");
const City = require("../../models/city.model");
const booking = require("../../helpers/booking.helper");
const tour = require("../../helpers/tour.helper");
const { escapeRegex } = require("../../helpers/data.helper");
const { contextDto } = require("../../src/helpers/dto");
const orders = require("../../controllers/admin/order.controller");

router.use((req, res, next) => {
  if(!req.permissions.includes("phone-order-manage") && !req.permissions.includes("setting-manage")) {
    return res.status(403).json({ code: "error", message: "Bạn không có quyền đặt tour qua tổng đài." });
  }
  next();
});

router.get("/list", (req, res) => orders.list(req, res, true));

const options = async (req, res) => {
  const filter = await tour.bookableFilter();
  if(typeof req.query.keyword === "string" && req.query.keyword.trim()) {
    filter.name = new RegExp(escapeRegex(req.query.keyword.trim().slice(0, 100)), "i");
  }
  const tours = await Tour.find(filter)
    .select("name departureDate locations priceNewAdult priceNewChildren priceNewBaby stockAdult stockChildren stockBaby")
    .sort({ departureDate: 1, _id: 1 })
    .limit(100);
  const ids = [...new Set(tours.flatMap(item => item.locations || []).map(String))];
  const cities = await City.find({ _id: { $in: ids } }).select("name");
  const departures = await require("../../models/departure.model").find({
    tourId: { $in: tours.map(item => item.id) }, status: "active",
    departureDate: { $gte: require("moment")().startOf("day").toDate() }
  }).sort({ departureDate: 1 });
  const result = tours.map(item => ({
    ...require("../../helpers/departure.helper").merge(item, null),
    departures: departures.filter(d => String(d.tourId) === item.id)
  }));
  res.json({ code: "success", data: { ...contextDto(res.locals), tours: result, cities } });
};

router.get("/create", options);
router.get("/options", options);

router.post("/create", require("../../middlewares/admin/rate-limit.middleware").order, async (req, res) => {
  const requestId = req.body?.requestId;
  if(typeof requestId !== "string" || !/^[a-f0-9]{32}$/.test(requestId)) {
    return res.status(400).json({ code: "error", message: "Mã yêu cầu không hợp lệ." });
  }
  const bookingRequestKey = req.account.id + ":" + requestId;
  const reply = order => res.json({
    code: "success", message: "Đã đặt tour cho khách hàng.",
    orderCode: order.code, phone: order.phone, data: { id: order.id }
  });
  try {
    const existing = await Order.findOne({ bookingRequestKey });
    if(existing) {
      return reply(existing);
    }
    const { requestId: ignored, ...body } = req.body;
    const order = await booking.create(body, {
      source: "phone", createdBy: req.account.id, bookingRequestKey
    });
    require("../../helpers/operations.helper").publish(req.app, "created", order);
    return reply(order);
  } catch(error) {
    if(error.code === 11000) {
      const existing = await Order.findOne({ bookingRequestKey });
      if(existing) {
        return reply(existing);
      }
    }
    return res.status(400).json({ code: "error", message: error.message });
  }
});

const phoneOrder = async (req, res, next) => {
  if(!mongoose.isValidObjectId(req.params.id) ||
    !await Order.exists({ _id: req.params.id, source: "phone", deleted: false })) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy đơn tổng đài." });
  }
  next();
};

router.get("/edit/:id", phoneOrder, orders.edit);
router.patch("/edit/:id", phoneOrder, orders.editPatch);

module.exports = router;
