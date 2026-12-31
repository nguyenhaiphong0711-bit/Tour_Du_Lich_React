export {};
const mongoose = require("mongoose");
const Waitlist = require("../models/tour-waitlist.model");
const Tour = require("../models/tour.model");
const Departure = require("../models/departure.model");
const categoryHelper = require("./category.helper");
const departureHelper = require("./departure.helper");
const notice = require("./travel-notice.helper");
const operations = require("./operations.helper");

const inventoryItem = item => ({
  tourId: String(item.tourId),
  departureId: item.departureId || "",
  locationFrom: String(item.locationFrom || ""),
  quantityAdult: Number(item.partySize) || 0,
  quantityChildren: 0,
  quantityBaby: 0
});

const releaseInventory = async (item, session) => {
  if(item.departureId) {
    await Departure.updateOne({ _id: item.departureId, tourId: item.tourId }, {
      $inc: { stockAdult: Number(item.partySize) || 0 }
    }, { session });
  } else {
    await Tour.updateOne({ _id: item.tourId, managedDepartures: { $ne: true } }, {
      $inc: { stockAdult: Number(item.partySize) || 0 }
    }, { session });
  }
};

module.exports.promoteForItem = async (item, session) => {
  const visibleIds = await categoryHelper.visibleIds();
  const filter = { category: { $in: visibleIds }, deleted: false, status: "active" };
  const waiting = await Waitlist.find({
    tourId: item.tourId,
    departureId: item.departureId || "",
    status: "waiting",
    isDemo: { $ne: true }
  }).sort({ createdAt: 1, _id: 1 }).limit(100).session(session);
  let offered = 0;
  for(const customer of waiting) {
    const requested = inventoryItem({ ...customer.toObject(), locationFrom: item.locationFrom || customer.locationFrom });
    const available = await departureHelper.available(requested, filter, session);
    if(!available) break;
    if(Number(available.stockAdult) < customer.partySize) break;
    const reserved = await departureHelper.reserve(requested, filter, session);
    if(!reserved) continue;
    const offerExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const updated = await Waitlist.findOneAndUpdate({ _id: customer.id, status: "waiting", version: customer.version || 0 }, {
      $set: {
        status: "offered",
        offeredAt: new Date(),
        offerExpiresAt,
        offerUnitPrice: Number(reserved.priceNewAdult) || 0
      },
      $inc: { version: 1 },
      $push: { history: { status: "offered", actor: "system", at: new Date() } }
    }, { new: true, session });
    if(!updated) {
      await releaseInventory(customer, session);
      continue;
    }
    await notice.create(
      updated.customerId,
      updated.id + ":waitlist:offered:" + String(updated.version),
      "Đã có chỗ cho tour bạn đang chờ",
      updated.tourNameSnapshot + " · Bạn có 24 giờ để xác nhận " + updated.partySize + " chỗ.",
      session
    );
    await operations.auditChange({
      action: "waitlist.offered",
      actor: "system",
      entityType: "tour-waitlist",
      entityId: updated.id,
      before: { status: "waiting", partySize: updated.partySize, version: customer.version || 0 },
      after: { status: "offered", partySize: updated.partySize, offerExpiresAt, version: updated.version },
      session
    });
    offered += 1;
  }
  return offered;
};

module.exports.closeOffer = async (current, status, actor, session) => {
  await releaseInventory(current, session);
  const updated = await Waitlist.findOneAndUpdate({
    _id: current.id,
    status: { $in: ["offered", "confirming"] },
    version: current.version
  }, {
    $set: { status },
    $unset: { activeKey: "" },
    $inc: { version: 1 },
    $push: { history: { status, actor: String(actor || "system"), at: new Date() } }
  }, { new: true, session });
  if(!updated) throw new Error("Hồ sơ chờ vừa được cập nhật ở nơi khác.");
  await notice.create(
    updated.customerId,
    updated.id + ":waitlist:" + status + ":" + String(updated.version),
    status === "expired" ? "Thời gian giữ chỗ đã kết thúc" : "Yêu cầu giữ chỗ đã được đóng",
    updated.tourNameSnapshot + (status === "expired" ? " · Chỗ đã được chuyển cho khách kế tiếp." : " · Bộ phận điều hành đã hủy phần giữ chỗ."),
    session
  );
  await operations.auditChange({
    action: "waitlist." + status,
    actor: actor || "system",
    entityType: "tour-waitlist",
    entityId: updated.id,
    before: { status: current.status, partySize: current.partySize, version: current.version },
    after: { status: updated.status, partySize: updated.partySize, version: updated.version },
    session
  });
  await module.exports.promoteForItem(current, session);
  return updated;
};

module.exports.processExpiredOffers = async () => {
  const expired = await Waitlist.find({
    status: "offered",
    offerExpiresAt: { $lte: new Date() },
    isDemo: { $ne: true }
  }).select("_id").sort({ offerExpiresAt: 1, _id: 1 }).limit(100).lean();
  for(const item of expired) {
    await mongoose.connection.transaction(async session => {
      const current = await Waitlist.findOne({
        _id: item._id,
        status: "offered",
        offerExpiresAt: { $lte: new Date() },
        isDemo: { $ne: true }
      }).session(session);
      if(!current) return;
      await module.exports.closeOffer(current, "expired", "system", session);
    });
  }
};

module.exports.releaseInventory = releaseInventory;
