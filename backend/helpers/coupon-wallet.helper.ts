export {};
const mongoose = require("mongoose");
const Coupon = require("../models/coupon.model");
const CouponCustomerUsage = require("../models/coupon-customer-usage.model");
const Order = require("../models/order.model");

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
    $or: [
      { _id: { $in: claimedIds } },
      {
        claimable: true,
        claimOpen: { $ne: false },
        status: "active",
        expiresAt: { $gt: now }
      }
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
    const canClaim = coupon.claimable && coupon.claimOpen !== false && active &&
      !claimed && claimInventoryAvailable && hasRemainingUsage(coupon);
    const canUse = active && claimed && accountCanUse && hasRemainingUsage(coupon);
    let status = "available";
    if(claimed && coupon.status !== "active") {
      status = "paused";
    } else if(claimed && coupon.expiresAt <= now) {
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
      claimOpen: coupon.claimOpen !== false,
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

module.exports.history = async customerId => {
  const claims = await CouponCustomerUsage.find({
    customerId: String(customerId),
    claimedAt: { $exists: true, $ne: null }
  })
    .select("couponId claimedAt")
    .sort({ claimedAt: -1, _id: -1 })
    .limit(100)
    .lean();
  if(!claims.length) {
    return [];
  }

  const couponIds = [...new Set(claims.map(claim => String(claim.couponId)))];
  const [coupons, orders] = await Promise.all([
    Coupon.find({ _id: { $in: couponIds } }).select("code").lean(),
    Order.find({
      customerId: String(customerId),
      publicCouponId: { $in: couponIds }
    })
      .select("code publicCouponId publicCouponReservationStatus total discount paymentStatus status createdAt updatedAt")
      .sort({ createdAt: -1, _id: -1 })
      .limit(200)
      .lean()
  ]);
  const codeById = new Map(coupons.map(coupon => [String(coupon._id), coupon.code]));
  const events = claims.map(claim => ({
    id: "claim:" + String(claim._id),
    type: "claimed",
    couponCode: codeById.get(String(claim.couponId)) || "Voucher chiến dịch",
    orderCode: "",
    amount: 0,
    status: "Đã lưu vào tài khoản",
    occurredAt: claim.claimedAt
  }));

  for(const order of orders) {
    const reservationStatus = order.publicCouponReservationStatus;
    const statusByReservation: Record<string, [string, string]> = {
      reserved: ["reserved", "Đang giữ cho đơn chờ thanh toán"],
      used: ["used", "Đã sử dụng"],
      released: ["released", "Đã hoàn lượt sau khi đơn hủy/hết hạn"]
    };
    const [type, status] = statusByReservation[String(reservationStatus)] ||
      ["updated", "Đơn đã cập nhật"];
    events.push({
      id: "order:" + String(order._id),
      type,
      couponCode: codeById.get(String(order.publicCouponId)) || "Voucher chiến dịch",
      orderCode: order.code || "",
      amount: Number(order.discount) || 0,
      status,
      occurredAt: order.updatedAt || order.createdAt
    });
  }
  return events
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
    .slice(0, 200);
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
      claimOpen: { $ne: false },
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
