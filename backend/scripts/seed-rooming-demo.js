const mongoose = require("mongoose");
const { buildRoomingListDemo } = require("../fixtures/rooming-list-demo");
const Order = require("../models/order.model");
const Partner = require("../models/partner.model");
const PartnerAssignment = require("../models/partner-assignment.model");
const RoomingList = require("../models/rooming-list.model");
const { Passenger } = require("../models/operations.model");

const main = async () => {
  const uri = process.env.ROOMING_DEMO_DB_URI || "";
  if(!uri) throw new Error("Set ROOMING_DEMO_DB_URI to a separate demo, development or test database.");
  if(process.env.NODE_ENV === "production") throw new Error("Không chạy seed dữ liệu demo khi NODE_ENV=production.");
  const parsedUri = new URL(uri);
  const databaseName = parsedUri.pathname.replace(/^\//, "");
  if(!/(demo|development|dev|test)/i.test(databaseName) || /prod/i.test(uri)) {
    throw new Error("Seed chỉ chấp nhận URI của database demo, development hoặc test; URI có dấu hiệu production bị từ chối.");
  }
  if(process.env.ALLOW_ISOLATED_DEMO_SEED !== "1") {
    throw new Error("Set ALLOW_ISOLATED_DEMO_SEED=1 để xác nhận database demo đã được cô lập.");
  }

  await mongoose.connect(uri);
  try {
    const demo = buildRoomingListDemo();
    const departureId = demo.order.items[0].departureId;
    await RoomingList.deleteOne({ departureId, isDemo: true });
    await PartnerAssignment.deleteMany({ departureId, isDemo: true });
    const existing = await Order.find({ code: demo.order.code }).select("_id");
    if(existing.length) {
      const orderIds = existing.map(order => order._id);
      await Passenger.deleteMany({ orderId: { $in: orderIds } });
      await Order.deleteMany({ _id: { $in: orderIds } });
    }
    const order = await Order.create(demo.order);
    const passengers = demo.passengers.map(person => ({
      ...person,
      personId: new mongoose.Types.ObjectId().toString(),
      tourId: demo.order.items[0].tourId,
      departureId
    }));
    await Passenger.create({ orderId: order._id, passengers });
    const hotel = await Partner.findOneAndUpdate(
      { name: demo.hotel.name, isDemo: true },
      { $set: demo.hotel },
      { new: true, upsert: true, runValidators: true }
    );
    const assignment = await PartnerAssignment.create({
      tourId: demo.order.items[0].tourId,
      departureId,
      partnerId: String(hotel.id),
      service: demo.service,
      serviceDate: new Date(demo.order.items[0].departureDate),
      status: "confirmed",
      isDemo: true
    });
    await RoomingList.create({
      departureId,
      hotelAssignmentId: String(assignment.id),
      version: 1,
      isDemo: true,
      rooms: demo.rooms.map(room => ({
        code: room.code,
        roomType: room.roomType,
        capacity: room.capacity,
        notes: room.notes,
        guests: room.guestIndexes.map(index => ({ orderId: String(order.id), personId: passengers[index].personId }))
      }))
    });
    console.log(`Seeded ${passengers.length} fictional guests into ${demo.rooms.length} rooms in the isolated demo database.`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch(error => {
  console.error("Rooming demo seed failed:", error.message);
  process.exitCode = 1;
  void mongoose.disconnect();
});
