export {};

const mongoose = require("mongoose");
const Joi = require("joi");
const { checkPermission } = require("../../middlewares/admin/auth.middleware");
const Tour = require("../../models/tour.model");
const Departure = require("../../models/departure.model");
const Order = require("../../models/order.model");
const { contextDto } = require("../../src/helpers/dto");


const schema = Joi.object({
  tourId: Joi.string().hex().length(24).required(),
  departureDate: Joi.date().iso().required(),
  ...Object.fromEntries(["priceNewAdult", "priceNewChildren", "priceNewBaby", "stockAdult", "stockChildren", "stockBaby"]
    .map(field => [field, Joi.number().integer().min(0).max(Number.MAX_SAFE_INTEGER).required()])),
  status: Joi.string().valid("active", "inactive").required()
});

const defineHandler = (handler: (req: TourRequest, res: TourResponse, next: any) => any) => handler;

module.exports.getList = defineHandler(async (req, res) => {
  const tours = await Tour.find({ deleted: false }).select("name managedDepartures").sort({ name: 1 });
  const departures = await Departure.find({}).sort({ departureDate: 1 });
  res.json({ code: "success", data: { ...contextDto(res.locals), tours, departures } });
});

module.exports.postCreate = defineHandler(async (req, res) => {
  const { error, value } = schema.validate(req.body);
  if(error || value.departureDate < require("moment")().startOf("day").toDate()) {
    return res.status(400).json({ code: "error", message: "Thông tin lịch khởi hành không hợp lệ." });
  }
  try {
    await mongoose.connection.transaction(async session => {
      const tour = await Tour.findOneAndUpdate({ _id: value.tourId, deleted: false },
        { $set: { managedDepartures: true } }, { session, new: true });
      if(!tour) {
        throw new Error("Không tìm thấy tour.");
      }
      if(!tour.managedDepartures) {
        throw new Error("Không thể chuyển lịch.");
      }
      const legacy = await Order.exists({
        items: { $elemMatch: { tourId: value.tourId, departureId: { $exists: false } } }, status: "initial"
      }).session(session);
      if(legacy) {
        throw new Error("Tour còn đơn theo lịch cũ. Cần xử lý các đơn này trước khi chuyển lịch.");
      }
      await Departure.create([value], { session });
    });
    res.json({ code: "success", message: "Đã tạo lịch khởi hành." });
  } catch(error) {
    res.status(400).json({ code: "error", message: error.code === 11000 ? "Ngày khởi hành đã tồn tại." : error.message });
  }
});

module.exports.patchEditById = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ code: "error", message: "ID không hợp lệ." });
  }
  const existing = await Departure.findById(req.params.id);
  if(!existing) {
    return res.status(404).json({ code: "error", message: "Không tìm thấy lịch." });
  }
  const { error, value } = schema.validate(req.body);
  if(error || value.tourId !== String(existing.tourId) || +value.departureDate !== +existing.departureDate) {
    return res.status(400).json({ code: "error", message: "Không đổi tour hoặc ngày của lịch đã tạo." });
  }
  await Departure.updateOne({ _id: existing.id }, { $set: value });
  res.json({ code: "success", message: "Đã cập nhật lịch." });
});
module.exports.checkPermission = checkPermission;
