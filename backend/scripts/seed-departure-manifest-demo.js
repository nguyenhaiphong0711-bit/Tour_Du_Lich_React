const mongoose = require("mongoose");
const { buildDepartureManifestDemo } = require("../fixtures/departure-manifest-demo");
const Order = require("../models/order.model");
const { Passenger } = require("../models/operations.model");

const main = async () => {
  const uri = process.env.PASSENGER_MANIFEST_DEMO_DB_URI || "";
  if(!uri) throw new Error("Set PASSENGER_MANIFEST_DEMO_DB_URI to a separate demo, development or test database.");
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
    const demo = buildDepartureManifestDemo();
    const existing = await Order.find({ code: demo.order.code }).select("_id").lean();
    if(existing.length) {
      await Passenger.deleteMany({ orderId: { $in: existing.map(order => order._id) } });
      await Order.deleteMany({ _id: { $in: existing.map(order => order._id) } });
    }
    const order = await Order.create(demo.order);
    await Passenger.create({ orderId: order._id, passengers: demo.passengers });
    console.log(`Seeded ${demo.passengers.length} fictional passengers across ${demo.order.items.length} departures into the isolated demo database.`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch(error => {
  console.error("Departure manifest demo seed failed:", error.message);
  process.exitCode = 1;
  void mongoose.disconnect();
});
