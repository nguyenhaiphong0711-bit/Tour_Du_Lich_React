export {};
const mongoose = require("mongoose");
const Coupon = require("../models/coupon.model");
const CouponCustomerUsage = require("../models/coupon-customer-usage.model");

const usageFilter = (couponId, customerId) => ({
  couponId: String(couponId),
  customerId: String(customerId)
});

const hasRemainingUsage = coupon => {
  const limit = Number(coupon.usageLimit) || 0;
  if(limit === 0) {
    return true;
  }
  return (Number(coupon.usedCount) || 0) + (Number(coupon.reservedCount) || 0) < limit;
};

module.exports.list = async customerId => {
  const claims = await CouponCustomerUsage.find({
    customerId: String(customerId),
    claimedAt: { $exists: true, $ne: null }
  })
    .select("couponId claimedAt usedCount reservedCount")
    .lean();
  const claimByCoupon = new Map<string, any>(
    claims.map((claim: any): [string, any] => [String(claim.couponId), claim])
  );
  const claimedIds = claims.map(claim => claim.couponId);
  const now = new Date();
  const coupons = await Coupon.find({
    claimable: true,
    $or: [
      { _id: { $in: claimedIds } },
      { status: "active", expiresAt: { $gt: now } }
    ]
  })
    .sort({ expiresAt: 1, _id: 1 })
    .limit(100)
    .lean();

  return coupons.map(coupon => {
    const claim = claimByCoupon.get(String(coupon._id));
    const claimed = Boolean(claim);
    const active = coupon.status === "active" && coupon.expiresAt > now;
    const accountUsed = Number(claim?.usedCount) || 0;
    const accountReserved = Number(claim?.reservedCount) || 0;
    const accountLimit = Number(coupon.perCustomerLimit) || 0;
    const accountCanUse = accountLimit === 0 || accountUsed + accountReserved < accountLimit;
    const claimLimit = Number(coupon.claimLimit) || 0;
    const claimInventoryAvailable = claimLimit === 0 ||
      (Number(coupon.claimedCount) || 0) < claimLimit;
    const canClaim = active && !claimed && claimInventoryAvailable && hasRemainingUsage(coupon);
    const canUse = active && claimed && accountCanUse && hasRemainingUsage(coupon);
    let status = "available";
    if(claimed && !active) {
      status = "expired";
    } else if(claimed && !accountCanUse) {
      status = "used";
    } else if(claimed) {
      status = "claimed";
    } else if(!claimInventoryAvailable || !hasRemainingUsage(coupon)) {
      status = "sold_out";
    }

    return {
      id: String(coupon._id),
      code: coupon.code,
      percent: coupon.percent,
      minTotal: coupon.minTotal || 0,
      maxDiscount: coupon.maxDiscount || 0,
      usageLimit: coupon.usageLimit || 0,
      perCustomerLimit: coupon.perCustomerLimit || 0,
      claimLimit,
      claimedCount: coupon.claimedCount || 0,
      expiresAt: coupon.expiresAt,
      claimedAt: claim?.claimedAt || null,
      customerUsedCount: accountUsed,
      customerReservedCount: accountReserved,
      claimed,
      canClaim,
      canUse,
      status
    };
  });
};

module.exports.claim = async (couponId, customerId) => {
  return mongoose.connection.transaction(async session => {
    const filter = usageFilter(couponId, customerId);
    const existing = await CouponCustomerUsage.findOne(filter).session(session);
    if(existing?.claimedAt) {
      throw new Error("Bạn đã lưu voucher này rồi.");
    }

    const now = new Date();
    const coupon = await Coupon.findOneAndUpdate({
      _id: couponId,
      claimable: true,
      status: "active",
      expiresAt: { $gt: now },
      $expr: {
        $and: [
          {
            $or: [
              { $eq: [{ $ifNull: ["$claimLimit", 0] }, 0] },
              { $lt: [{ $ifNull: ["$claimedCount", 0] }, "$claimLimit"] }
            ]
          },
          {
            $or: [
              { $eq: [{ $ifNull: ["$usageLimit", 0] }, 0] },
              {
                $lt: [
                  {
                    $add: [
                      { $ifNull: ["$usedCount", 0] },
                      { $ifNull: ["$reservedCount", 0] }
                    ]
                  },
                  "$usageLimit"
                ]
              }
            ]
          }
        ]
      }
    }, {
      $inc: { claimedCount: 1 }
    }, {
      new: true,
      session
    });

    if(!coupon) {
      throw new Error("Voucher đã hết lượt nhận, hết lượt dùng hoặc không còn hiệu lực.");
    }

    if(existing) {
      existing.claimedAt = now;
      await existing.save({ session });
    } else {
      await CouponCustomerUsage.create([{
        couponId: String(coupon._id),
        customerId: String(customerId),
        usedCount: 0,
        reservedCount: 0,
        claimedAt: now
      }], { session });
    }

    return {
      id: String(coupon._id),
      code: coupon.code,
      percent: coupon.percent,
      maxDiscount: coupon.maxDiscount,
      expiresAt: coupon.expiresAt,
      claimedAt: now
    };
  });
};
