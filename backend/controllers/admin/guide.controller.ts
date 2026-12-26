export {};

const Partner = require("../../models/partner.model");
const Assignment = require("../../models/partner-assignment.model");
const Order = require("../../models/order.model");
const Ticket = require("../../models/travel-ticket.model");
const operations = require("../../helpers/operations.helper");
const fail = (res, message, status = 400) => res.status(status).json({ code: "error", message });



const assignments = res => Assignment.find({
  partnerId: { $in: res.locals.tourIds }, status: "confirmed", deleted: false
});
const day = value => new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const permitted = (rows, item) => rows.some(row => row.tourId === item.tourId &&
  (row.departureId ? row.departureId === (item.departureId || "") :
    day(row.serviceDate) === day(item.departureDate)));

const defineHandler = (handler: (req: TourRequest, res: TourResponse, next: any) => any) => handler;

module.exports.middleware1 = defineHandler(async (req, res, next) => {
  if(!req.permissions.includes("guide-serve")) {
    return fail(res, "Không có quyền hướng dẫn viên.", 403);
  }
  const partners = await Partner.find({ accountId: req.account.id, type: "guide", status: "active", deleted: false });
  res.locals.tourIds = partners.map(partner => partner.id);
  next();
});

module.exports.getList = defineHandler(async (req, res) => {
  const rows = await assignments(res);
  const orders = await Order.find({
    deleted: false, paymentStatus: "paid", status: { $ne: "cancel" },
    "items.tourId": { $in: rows.map(row => row.tourId) }
  }).select("code fullName items status paymentStatus").sort({ createdAt: -1 }).limit(500);
  const groups = [];
  for(const order of orders) {
    for(const [index, item] of order.items.entries()) {
      if(permitted(rows, item)) {
        const ticket = await require("../../helpers/ticket.helper").issue(order, index);
        groups.push({
          orderCode: order.code, guest: order.fullName, tour: item.name,
          departureDate: item.departureDate, checkedAt: ticket.checkedAt
        });
      }
    }
  }
  const { contextDto } = require("../../src/helpers/dto");
  res.json({ code: "success", data: { ...contextDto(res.locals), groups } });
});

module.exports.postCheckIn = defineHandler(async (req, res) => {
  const token = req.body?.token;
  if(typeof token !== "string" || !/^[a-f0-9]{48}$/.test(token)) {
    return fail(res, "Mã vé không hợp lệ.");
  }
  const ticket = await Ticket.findOne({ token });
  if(!ticket) {
    return fail(res, "Không tìm thấy vé.", 404);
  }
  const order = await Order.findOne({ _id: ticket.orderId, deleted: false, paymentStatus: "paid", status: { $ne: "cancel" } });
  const rows = await assignments(res);
  if(!order || !order.items[ticket.itemIndex] || !permitted(rows, order.items[ticket.itemIndex])) {
    return fail(res, "Vé không thuộc đoàn được giao.", 403);
  }
  const updated = await Ticket.findOneAndUpdate({ _id: ticket.id, checkedAt: null }, {
    $set: { checkedAt: new Date(), checkedBy: req.account.id }
  }, { new: true });
  if(!updated) {
    return fail(res, "Vé đã được check-in.", 409);
  }
  await operations.audit("ticket.checked", req.account.id, ticket.id);
  res.json({ code: "success", data: { guest: order.fullName, tour: order.items[ticket.itemIndex].name } });
});

