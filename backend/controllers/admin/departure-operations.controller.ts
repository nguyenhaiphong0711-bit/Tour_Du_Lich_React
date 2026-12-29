export {};
const mongoose = require("mongoose");
const Joi = require("joi");
const { defineHandler } = require("../../helpers/controller.helper");
const Departure = require("../../models/departure.model");
const DepartureOperations = require("../../models/departure-operations.model");
const Tour = require("../../models/tour.model");
const Order = require("../../models/order.model");
const { Audit } = require("../../models/operations.model");

const checklist = [
  ["supplier", "Xác nhận nhà cung cấp và dịch vụ"],
  ["transport", "Xác nhận xe và điểm đón"],
  ["guide", "Phân công hướng dẫn viên"],
  ["passengers", "Chốt danh sách hành khách"],
  ["documents", "Chuẩn bị vé và chứng từ"],
  ["customer", "Thông báo lịch trình cho khách"]
];
const statusOrder = ["planned", "preparing", "ready", "in-progress", "completed", "closed"];
const withChecklist = list => checklist.map(([key, label]) => {
  const existing = list.find(item => item.key === key);
  return existing || { key, label, done: false };
});

const getDeparture = async id => {
  if(!mongoose.isValidObjectId(id)) return null;
  return Departure.findById(id);
};

const getOrCreateOperations = async (departureId, session) => DepartureOperations.findOneAndUpdate(
  { departureId },
  { $setOnInsert: { departureId, checklist: withChecklist([]) } },
  { upsert: true, new: true, session, setDefaultsOnInsert: true }
);

const audit = async (action, actor, departureId, session) => Audit.create([{
  action,
  actor: String(actor),
  actorType: "admin",
  entityType: "departure",
  entityId: String(departureId)
}], { session });

module.exports.getList = defineHandler(async (_req, res) => {
  const departures = await Departure.find({}).sort({ departureDate: 1 }).limit(500).lean();
  const tourIds = [...new Set(departures.map(item => String(item.tourId)))];
  const tours = await Tour.find({ _id: { $in: tourIds } }).select("name").lean();
  const tourNames = new Map(tours.map(tour => [String(tour._id), tour.name]));
  const departureIds = departures.map(item => item._id);
  const operations = await DepartureOperations.find({ departureId: { $in: departureIds } }).lean();
  const operationsByDeparture = new Map(operations.map(item => [String(item.departureId), item]));
  const rows = departures.map(departure => ({
    ...departure,
    id: String(departure._id),
    tourName: tourNames.get(String(departure.tourId)) || "Tour chưa xác định",
    operations: operationsByDeparture.get(String(departure._id)) || {
      status: "planned",
      checklist: withChecklist([]),
      incidents: [],
      itineraryChanges: []
    }
  }));
  res.json({ code: "success", data: { departures: rows } });
});

module.exports.patchChecklist = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    key: Joi.string().valid(...checklist.map(item => item[0])).required(),
    done: Joi.boolean().required()
  }).validate(req.body);
  if(error) return res.status(400).json({ code: "error", message: "Nội dung checklist không hợp lệ." });
  const departure = await getDeparture(req.params.id);
  if(!departure) return res.status(404).json({ code: "error", message: "Không tìm thấy lịch khởi hành." });
  const updated = await mongoose.connection.transaction(async session => {
    const operation = await getOrCreateOperations(departure.id, session);
    if(["in-progress", "completed", "closed"].includes(operation.status)) {
      throw new Error("Checklist đã khóa khi chuyến bắt đầu.");
    }
    operation.checklist = withChecklist(operation.checklist);
    const item = operation.checklist.find(row => row.key === value.key);
    item.done = value.done;
    item.doneBy = value.done ? String(req.account.id) : "";
    item.doneAt = value.done ? new Date() : undefined;
    if(operation.status === "planned") operation.status = "preparing";
    if(operation.status === "ready" && !operation.checklist.every(row => row.done)) operation.status = "preparing";
    operation.updatedBy = String(req.account.id);
    await operation.save({ session });
    await audit("departure.checklist.updated", req.account.id, departure.id, session);
    return operation;
  });
  res.json({ code: "success", data: updated });
});

module.exports.patchStatus = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({ status: Joi.string().valid(...statusOrder).required(), closeSummary: Joi.string().trim().max(2000).allow("") }).validate(req.body);
  if(error) return res.status(400).json({ code: "error", message: "Trạng thái điều hành không hợp lệ." });
  const departure = await getDeparture(req.params.id);
  if(!departure) return res.status(404).json({ code: "error", message: "Không tìm thấy lịch khởi hành." });
  try {
    const updated = await mongoose.connection.transaction(async session => {
      const operation = await getOrCreateOperations(departure.id, session);
      const currentIndex = statusOrder.indexOf(operation.status);
      const nextIndex = statusOrder.indexOf(value.status);
      if(nextIndex !== currentIndex + 1) throw new Error("Chỉ được chuyển tuần tự sang bước điều hành tiếp theo.");
      if(value.status === "ready" && !withChecklist(operation.checklist).every(item => item.done)) {
        throw new Error("Hoàn tất checklist trước khi xác nhận sẵn sàng.");
      }
      if(value.status === "closed") {
        if(operation.incidents.some(item => item.status === "open")) throw new Error("Cần xử lý hết sự cố đang mở trước khi chốt chuyến.");
        if(!value.closeSummary || value.closeSummary.trim().length < 10) throw new Error("Nhập tổng kết chuyến đi tối thiểu 10 ký tự.");
        operation.closeSummary = value.closeSummary.trim();
        operation.closedAt = new Date();
      }
      operation.status = value.status;
      operation.updatedBy = String(req.account.id);
      await operation.save({ session });
      await audit("departure.status.updated", req.account.id, departure.id, session);
      return operation;
    });
    res.json({ code: "success", data: updated });
  } catch(error) {
    res.status(400).json({ code: "error", message: error.message });
  }
});

module.exports.postIncident = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    title: Joi.string().trim().min(3).max(160).required(),
    description: Joi.string().trim().max(2000).allow(""),
    priority: Joi.string().valid("low", "normal", "high").default("normal"),
    assignedTo: Joi.string().trim().max(120).allow("")
  }).validate(req.body);
  if(error) return res.status(400).json({ code: "error", message: "Thông tin sự cố không hợp lệ." });
  const departure = await getDeparture(req.params.id);
  if(!departure) return res.status(404).json({ code: "error", message: "Không tìm thấy lịch khởi hành." });
  const operation = await mongoose.connection.transaction(async session => {
    const current = await getOrCreateOperations(departure.id, session);
    if(["completed", "closed"].includes(current.status)) throw new Error("Chuyến đã hoàn tất, không thể thêm sự cố.");
    current.incidents.push({ ...value, createdBy: String(req.account.id) });
    current.updatedBy = String(req.account.id);
    await current.save({ session });
    await audit("departure.incident.created", req.account.id, departure.id, session);
    return current;
  });
  res.json({ code: "success", data: operation });
});

module.exports.patchIncident = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({ resolution: Joi.string().trim().min(3).max(1000).required() }).validate(req.body);
  if(error) return res.status(400).json({ code: "error", message: "Nhập nội dung xử lý sự cố." });
  const departure = await getDeparture(req.params.id);
  if(!departure) return res.status(404).json({ code: "error", message: "Không tìm thấy lịch khởi hành." });
  const operation = await DepartureOperations.findOne({ departureId: departure.id });
  const item = operation?.incidents.id(req.params.incidentId);
  if(!item) return res.status(404).json({ code: "error", message: "Không tìm thấy sự cố." });
  item.status = "resolved";
  item.resolution = value.resolution;
  item.resolvedBy = String(req.account.id);
  item.resolvedAt = new Date();
  operation.updatedBy = String(req.account.id);
  await operation.save();
  await audit("departure.incident.resolved", req.account.id, departure.id, undefined);
  res.json({ code: "success", data: operation });
});

module.exports.postItineraryChange = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    summary: Joi.string().trim().min(5).max(240).required(),
    reason: Joi.string().trim().max(1000).allow("")
  }).validate(req.body);
  if(error) return res.status(400).json({ code: "error", message: "Thông tin thay đổi lịch trình không hợp lệ." });
  const departure = await getDeparture(req.params.id);
  if(!departure) return res.status(404).json({ code: "error", message: "Không tìm thấy lịch khởi hành." });
  try {
    await mongoose.connection.transaction(async session => {
      const operation = await getOrCreateOperations(departure.id, session);
      if(["completed", "closed"].includes(operation.status)) throw new Error("Chuyến đã kết thúc, không thể đổi lịch trình.");
      operation.itineraryChanges.push({ ...value, createdBy: String(req.account.id) });
      operation.updatedBy = String(req.account.id);
      await operation.save({ session });
      const orders = await Order.find({
        status: { $ne: "cancel" },
        items: { $elemMatch: { departureId: String(departure.id) } }
      }).select("customerId code").session(session);
      const notice = require("../../helpers/travel-notice.helper");
      for(const order of orders) {
        await notice.create(order.customerId, `departure-change:${departure.id}:${operation.itineraryChanges.at(-1).id}:${order.id}`,
          "Cập nhật lịch trình tour", `Đơn ${order.code}: ${value.summary}${value.reason ? ` Lý do: ${value.reason}` : ""}`, session);
      }
      await audit("departure.itinerary.updated", req.account.id, departure.id, session);
    });
    res.json({ code: "success", message: "Đã lưu thay đổi và tạo thông báo cho khách có đơn ở lịch này." });
  } catch(error) {
    res.status(400).json({ code: "error", message: error.message });
  }
});
