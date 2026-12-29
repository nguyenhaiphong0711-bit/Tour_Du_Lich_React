export {};
const mongoose = require("mongoose");
const Joi = require("joi");
const { defineHandler, ok, fail } = require("../../helpers/controller.helper");
const Departure = require("../../models/departure.model");
const DepartureOperations = require("../../models/departure-operations.model");
const Tour = require("../../models/tour.model");
const Order = require("../../models/order.model");
const Expense = require("../../models/tour-expense.model");
const { Refund } = require("../../models/operations.model");
const { Audit } = require("../../models/operations.model");
const { contextDto } = require("../../src/helpers/dto");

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

module.exports.financePermission = defineHandler((req, res, next) => {
  if (
    !["finance-reconcile", "business-manage", "setting-manage"].some(
      (permission) => req.permissions.includes(permission),
    )
  ) {
    return fail(res, "Bạn không có quyền quyết toán tài chính chuyến đi.", 403);
  }
  next();
});

module.exports.getSettlementList = defineHandler(async (req, res) => {
  const operations = await DepartureOperations.find({ status: "closed" })
    .sort({ closedAt: -1, updatedAt: -1 })
    .limit(500)
    .lean();
  const departureIds = operations.map((item) => item.departureId);
  const departures = await Departure.find({ _id: { $in: departureIds } })
    .sort({ departureDate: -1 })
    .lean();
  const tourIds = [...new Set(departures.map((item) => String(item.tourId)))];
  const tours = await Tour.find({ _id: { $in: tourIds } })
    .select("name")
    .lean();
  const operationByDeparture = new Map<string, any>(
    operations.map((item) => [String(item.departureId), item]),
  );
  const tourNameById = new Map(
    tours.map((item) => [String(item._id), item.name]),
  );
  ok(res, {
    ...contextDto({ account: req.account, permissions: req.permissions }),
    departures: departures.map((departure) => ({
      id: String(departure._id),
      departureDate: departure.departureDate,
      tourName:
        tourNameById.get(String(departure.tourId)) || "Tour chưa xác định",
      operations: {
        status: "closed",
        settlement: operationByDeparture.get(String(departure._id))?.settlement,
      },
    })),
  });
});

const calculateSettlement = async (departure, session) => {
  const departureId = String(departure.id || departure._id);
  const orders = await Order.find({
    deleted: false,
    paymentStatus: "paid",
    status: { $ne: "cancel" },
    items: { $elemMatch: { departureId } },
  })
    .select("code total subTotal items")
    .session(session)
    .lean();
  const orderIds = orders.map((order) => order._id);
  const refunds = await Refund.find({
    orderId: { $in: orderIds },
    status: "completed",
  })
    .select("orderId amount")
    .session(session)
    .lean();
  const refundByOrder = new Map(
    refunds.map((refund) => [
      String(refund.orderId),
      Number(refund.amount || 0),
    ]),
  );
  const orderRows = [];
  for (const order of orders) {
    const items = order.items.filter(
      (item) => String(item.departureId || "") === departureId,
    );
    let gross = 0;
    for (const item of items) {
      gross +=
        Number(item.quantityAdult || 0) * Number(item.priceNewAdult || 0);
      gross +=
        Number(item.quantityChildren || 0) * Number(item.priceNewChildren || 0);
      gross += Number(item.quantityBaby || 0) * Number(item.priceNewBaby || 0);
    }
    if (gross <= 0) continue;
    const subTotal = Number(order.subTotal || 0);
    const ratio = subTotal > 0 ? gross / subTotal : 0;
    const netBeforeRefund =
      gross * (subTotal > 0 ? Number(order.total || 0) / subTotal : 0);
    const refund = Number(refundByOrder.get(String(order._id)) || 0) * ratio;
    const grossAmount = Math.round(gross);
    const netAmount = Math.round(netBeforeRefund);
    const refundAmount = Math.round(refund);
    orderRows.push({
      orderId: String(order._id),
      code: order.code,
      gross: grossAmount,
      discount: grossAmount - netAmount,
      refunded: refundAmount,
      revenue: netAmount - refundAmount,
    });
  }

  const expenses = await Expense.find({ departureId, deleted: false })
    .select("title planned actual incurredAt")
    .sort({ incurredAt: 1, _id: 1 })
    .session(session)
    .lean();
  const expenseRows = expenses.map((expense) => ({
    expenseId: String(expense._id),
    title: expense.title,
    planned: Number(expense.planned || 0),
    actual: Number(expense.actual || 0),
    incurredAt: expense.incurredAt,
  }));
  const sum = (rows, key) =>
    rows.reduce((total, row) => total + Number(row[key] || 0), 0);
  const grossRevenue = sum(orderRows, "gross");
  const allocatedDiscount = sum(orderRows, "discount");
  const refunded = sum(orderRows, "refunded");
  const revenue = sum(orderRows, "revenue");
  const plannedExpenses = sum(expenseRows, "planned");
  const actualExpenses = sum(expenseRows, "actual");
  return {
    orderCount: orderRows.length,
    grossRevenue,
    allocatedDiscount,
    refunded,
    revenue,
    expenseCount: expenseRows.length,
    plannedExpenses,
    actualExpenses,
    profit: revenue - actualExpenses,
    orders: orderRows,
    expenses: expenseRows,
  };
};

const findSettlementContext = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const departure = await Departure.findById(id);
  if (!departure) return null;
  const operation = await DepartureOperations.findOne({
    departureId: departure.id,
  });
  return { departure, operation };
};

module.exports.getSettlement = defineHandler(async (req, res) => {
  const context = await findSettlementContext(req.params.id);
  if (!context?.operation)
    return fail(res, "Không tìm thấy chuyến điều hành.", 404);
  if (context.operation.status !== "closed")
    return fail(res, "Chỉ xem quyết toán sau khi chuyến đã chốt.", 409);
  if (context.operation.settlement)
    return ok(res, { settlement: context.operation.settlement });
  const settlement = await calculateSettlement(context.departure, null);
  ok(res, { settlement: { status: "preview", ...settlement } });
});

module.exports.postSettlement = defineHandler(async (req, res) => {
  const { error, value } = Joi.object({
    notes: Joi.string().trim().max(2000).allow("").default(""),
  }).validate(req.body);
  if (error) return fail(res, "Ghi chú quyết toán không hợp lệ.");
  if (!mongoose.isValidObjectId(req.params.id))
    return fail(res, "ID lịch khởi hành không hợp lệ.");
  try {
    const settlement = await mongoose.connection.transaction(
      async (session) => {
        const departure = await Departure.findById(req.params.id).session(
          session,
        );
        if (!departure)
          throw Object.assign(new Error("Không tìm thấy lịch khởi hành."), {
            statusCode: 404,
          });
        const operation = await DepartureOperations.findOne({
          departureId: departure.id,
        }).session(session);
        if (!operation || operation.status !== "closed") {
          throw Object.assign(
            new Error("Chỉ quyết toán sau khi chuyến đã chốt."),
            { statusCode: 409 },
          );
        }
        if (operation.settlement) {
          throw Object.assign(new Error("Chuyến này đã được quyết toán."), {
            statusCode: 409,
          });
        }
        const snapshot = await calculateSettlement(departure, session);
        await Departure.updateOne(
          { _id: departure.id },
          { $inc: { expenseRevision: 1 } },
          { session },
        );
        operation.settlement = {
          ...snapshot,
          status: "confirmed",
          confirmedBy: String(req.account.id),
          confirmedAt: new Date(),
          notes: value.notes,
        };
        operation.updatedBy = String(req.account.id);
        await operation.save({ session });
        await require("../../helpers/operations.helper").audit(
          "departure.settlement.confirmed",
          req.account.id,
          departure.id,
          "",
          session,
        );
        return operation.settlement;
      },
    );
    ok(res, { settlement });
  } catch (error) {
    return fail(
      res,
      error.message || "Không lưu được quyết toán.",
      error.statusCode || 400,
    );
  }
});

module.exports.getSettlementExport = defineHandler(async (req, res) => {
  const context = await findSettlementContext(req.params.id);
  if (!context?.operation?.settlement)
    return fail(res, "Chưa có quyết toán được xác nhận.", 404);
  const settlement = context.operation.settlement;
  const tour = await Tour.findById(context.departure.tourId)
    .select("name")
    .lean();
  const subtitle = `Tour: ${tour?.name || "Chưa xác định"} · Ngày khởi hành: ${new Date(context.departure.departureDate).toLocaleDateString("vi-VN", { timeZone: "UTC" })} · Xác nhận: ${new Date(settlement.confirmedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`;
  const workbook =
    await require("../../helpers/excel-report.helper").createWorkbook({
      sheets: [
        {
          name: "Tổng quyết toán",
          title: "QUYẾT TOÁN TÀI CHÍNH CHUYẾN TOUR",
          subtitle,
          columns: [
            { key: "metric", header: "Chỉ tiêu", type: "text", width: 42 },
            { key: "value", header: "Số tiền (VND)", type: "money", width: 24 },
            { key: "count", header: "Số lượng", type: "integer", width: 18 },
          ],
          rows: [
            {
              metric: "Doanh thu trước giảm giá",
              value: settlement.grossRevenue,
              count: settlement.orderCount,
            },
            { metric: "Giảm giá phân bổ", value: settlement.allocatedDiscount },
            { metric: "Hoàn tiền đã hoàn tất", value: settlement.refunded },
            {
              metric: "Doanh thu thực thu sau giảm và hoàn",
              value: settlement.revenue,
            },
            {
              metric: "Chi phí dự toán gắn chuyến",
              value: settlement.plannedExpenses,
              count: settlement.expenseCount,
            },
            {
              metric: "Chi phí thực tế gắn chuyến",
              value: settlement.actualExpenses,
            },
            {
              metric: "Chênh lệch doanh thu - chi phí thực tế",
              value: settlement.profit,
            },
          ],
        },
        {
          name: "Đơn hàng",
          title: "DOANH THU VÀ HOÀN TIỀN THEO ĐƠN",
          subtitle,
          columns: [
            { key: "code", header: "Mã đơn", type: "text", width: 22 },
            {
              key: "gross",
              header: "Giá dòng gốc (VND)",
              type: "money",
              width: 23,
            },
            {
              key: "discount",
              header: "Giảm giá phân bổ (VND)",
              type: "money",
              width: 25,
            },
            {
              key: "refunded",
              header: "Hoàn tiền (VND)",
              type: "money",
              width: 22,
            },
            {
              key: "revenue",
              header: "Doanh thu ròng (VND)",
              type: "money",
              width: 24,
            },
          ],
          rows: settlement.orders,
          totals: {
            code: "TỔNG CỘNG",
            gross: settlement.grossRevenue,
            discount: settlement.allocatedDiscount,
            refunded: settlement.refunded,
            revenue: settlement.revenue,
          },
        },
        {
          name: "Chi phí chuyến",
          title: "CHI PHÍ GẮN VỚI LỊCH KHỞI HÀNH",
          subtitle:
            subtitle +
            " · Chi phí tour chung không gắn lịch không nằm trong bảng này.",
          columns: [
            { key: "title", header: "Khoản chi", type: "text", width: 36 },
            {
              key: "incurredAt",
              header: "Ngày phát sinh",
              type: "date",
              width: 20,
            },
            {
              key: "planned",
              header: "Dự toán (VND)",
              type: "money",
              width: 23,
            },
            {
              key: "actual",
              header: "Thực tế (VND)",
              type: "money",
              width: 23,
            },
          ],
          rows: settlement.expenses,
          totals: {
            title: "TỔNG CỘNG",
            planned: settlement.plannedExpenses,
            actual: settlement.actualExpenses,
          },
        },
      ],
    });
  res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.set(
    "Content-Disposition",
    `attachment; filename="quyet-toan-chuyen-${req.params.id}.xlsx"`,
  );
  res.send(workbook);
});
