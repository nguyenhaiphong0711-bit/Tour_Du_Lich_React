import mongoose from "mongoose";

let nextCheck = 0;

export async function runMaintenance() {
  await require("../helpers/booking.helper").releaseExpired();
  await require("../helpers/waitlist.helper").processExpiredOffers();
  await require("../helpers/operations.helper").processMail();
}

// Khi có lưu lượng, kiểm tra tác vụ đến hạn tối đa mỗi phút trên mỗi instance.
export async function checkMaintenance() {
  if(Date.now() < nextCheck) return;
  nextCheck = Date.now() + 60000;
  const leases = mongoose.connection.collection("maintenance_leases");
  const now = new Date();
  try {
    const lease = await leases.findOneAndUpdate(
      { _id: "maintenance" as never, until: { $lte: now } },
      { $set: { until: new Date(+now + 120000) } },
      { upsert: true, returnDocument: "after" }
    );
    if(!lease) return;
  } catch(error) {
    if((error as { code?: number }).code === 11000) return;
    throw error;
  }
  try {
    await runMaintenance();
  } finally {
    await leases.updateOne({ _id: "maintenance" as never }, { $set: { until: new Date(Date.now() + 60000) } });
  }
}
