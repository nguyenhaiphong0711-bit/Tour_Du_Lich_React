export {};
const { defineHandler, fail } = require("../../helpers/controller.helper");
const Joi = require("joi");
const mongoose = require("mongoose");
const Waitlist = require("../../models/tour-waitlist.model");
const operations = require("../../helpers/operations.helper");
const waitlistHelper = require("../../helpers/waitlist.helper");
const { contextDto } = require("../../src/helpers/dto");

const statuses = ["waiting", "offered", "confirming", "contacted", "booked", "cancelled", "expired"];
const statusNames = {
  waiting: "Đang chờ",
  offered: "Đang giữ chỗ",
  confirming: "Đang xác nhận",
  contacted: "Đã liên hệ",
  booked: "Đã đặt tour",
  cancelled: "Đã hủy",
  expired: "Đã hết hạn"
};
const transitions = {
  waiting: ["contacted", "cancelled", "expired"],
  contacted: ["waiting", "booked", "cancelled", "expired"],
  offered: ["cancelled", "expired"],
  confirming: [],
  booked: [],
  cancelled: [],
  expired: []
};

module.exports.get = defineHandler(async (req, res) => {
  await waitlistHelper.processExpiredOffers();
  const status = String(req.query.status || "all");
  const keyword = String(req.query.keyword || "").trim().slice(0, 100);
  const page = Number(req.query.page || 1);
  if(!["all", ...statuses].includes(status) || !Number.isSafeInteger(page) || page < 1 || page > 10000) {
    return fail(res, "Bộ lọc danh sách chờ không hợp lệ.");
  }
  const baseFilter: Record<string, unknown> = {};
  if(keyword) {
    const expression = new RegExp(keyword.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"), "i");
    baseFilter.$or = [
      { tourNameSnapshot: expression },
      { customerNameSnapshot: expression },
      { customerEmailSnapshot: expression },
      { customerPhoneSnapshot: expression }
    ];
  }
  const filter: Record<string, unknown> = { ...baseFilter };
  if(status !== "all") filter.status = status;
  const [items, total, counts] = await Promise.all([
    Waitlist.find(filter).sort({ createdAt: 1, _id: 1 }).skip((page - 1) * 30).limit(30).lean(),
    Waitlist.countDocuments(filter),
    Promise.all(statuses.map(async item => [
      item,
      await Waitlist.countDocuments({ ...baseFilter, status: item })
    ] as const))
  ]);
  res.json({
    code: "success",
    data: {
      ...contextDto(res.locals),
      pageTitle: "Danh sách chờ chỗ",
      items: items.map(item => ({
        id: String(item._id),
        tourId: String(item.tourId),
        departureId: item.departureId || "",
        tourName: item.tourNameSnapshot,
        departureDate: item.departureDateSnapshot || null,
        customerName: item.customerNameSnapshot,
        customerEmail: item.customerEmailSnapshot,
        customerPhone: item.customerPhoneSnapshot || "",
        partySize: item.partySize,
        status: item.status,
        statusName: statusNames[item.status],
        contactedAt: item.contactedAt || null,
        bookedAt: item.bookedAt || null,
        offeredAt: item.offeredAt || null,
        offerExpiresAt: item.offerExpiresAt || null,
        offerUnitPrice: item.offerUnitPrice || 0,
        resultOrderId: item.resultOrderId || "",
        locationFrom: item.locationFrom || "",
        isDemo: !!item.isDemo,
        version: item.version || 0,
        createdAt: item.createdAt,
        history: (item.history || []).map(event => ({
          status: event.status,
          actor: event.actor || "",
          at: event.at || null
        }))
      })),
      counts: Object.fromEntries(counts),
      total,
      page,
      pageSize: 30
    }
  });
});

module.exports.patchById = defineHandler(async (req, res) => {
  if(!mongoose.isValidObjectId(req.params.id)) return fail(res, "Hồ sơ chờ không hợp lệ.", 400);
  const { error, value } = Joi.object({
    status: Joi.string().valid(...statuses).required(),
    version: Joi.number().integer().min(0).required()
  }).validate(req.body);
  if(error) return fail(res, "Thông tin cập nhật không hợp lệ.");
  const current = await Waitlist.findById(req.params.id);
  if(!current) return fail(res, "Không tìm thấy hồ sơ chờ.", 404);
  if(value.status !== current.status && !transitions[current.status]?.includes(value.status)) {
    return fail(res, "Trạng thái hiện tại không cho phép thao tác này.", 409);
  }
  const update: Record<string, unknown> = { status: value.status };
  if(value.status === "contacted" && current.status !== "contacted") update.contactedAt = new Date();
  if(value.status === "booked") update.bookedAt = new Date();
  const unsetActive = ["booked", "cancelled", "expired"].includes(value.status);
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      if(current.status === "offered" && ["cancelled", "expired"].includes(value.status)) {
        updated = await waitlistHelper.closeOffer(current, value.status, req.account.id, session);
        return;
      }
      updated = await Waitlist.findOneAndUpdate({
        _id: current.id,
        status: current.status,
        version: value.version
      }, {
        $set: update,
        ...(unsetActive ? { $unset: { activeKey: "" } } : {}),
        $inc: { version: 1 },
        $push: { history: { status: value.status, actor: String(req.account.id), at: new Date() } }
      }, { new: true, session });
      if(!updated) return;
      await operations.auditChange({
        action: "waitlist." + value.status,
        actor: req.account.id,
        entityType: "tour-waitlist",
        entityId: updated.id,
        before: { status: current.status, partySize: current.partySize, version: current.version },
        after: { status: updated.status, partySize: updated.partySize, version: updated.version },
        session
      });
      if(!updated.isDemo && value.status === "contacted" && current.status !== "contacted") {
        await require("../../helpers/travel-notice.helper").create(
          updated.customerId,
          updated.id + ":waitlist:contacted",
          "Có cập nhật chỗ tour bạn đang chờ",
          updated.tourNameSnapshot + " · Bộ phận điều hành sẽ liên hệ với bạn.",
          session
        );
      }
    });
  } finally {
    await session.endSession();
  }
  if(!updated) return fail(res, "Hồ sơ vừa được cập nhật ở nơi khác. Vui lòng tải lại.", 409);
  res.json({ code: "success", data: { id: String(updated.id), status: updated.status, version: updated.version } });
});
