export {};
const Coupon = require("../models/coupon.model");
const Order = require("../models/order.model");

const normalizeCode = code => String(code || "")
  .trim()
  .toUpperCase();

const discountAmount = (coupon, total) => {
  const discount = Math.floor(total * coupon.percent / 100);
  const maxDiscount = Number(coupon.maxDiscount) || 0;
  return Math.min(total, maxDiscount > 0 ? Math.min(discount, maxDiscount) : discount);
};

module.exports.discount = async (code, total, session) => {
  if(!code) {
    return 0;
  }
  let query = Coupon.findOne({
    code: normalizeCode(code),
    status: "active",
    expiresAt: {
      $gt: new Date()
    }
  });
  if(session) {
    query = query.session(session);
  }
  const coupon = await query;
  if(!coupon || total < (Number(coupon.minTotal) || 0)) {
    throw new Error("Mã giảm giá không hợp lệ, đã hết hạn hoặc chưa đủ giá trị đơn tối thiểu.");
  }
  return discountAmount(coupon, total);
};

module.exports.reserve = async (code, total, session) => {
  if(!code) {
    return null;
  }

  const coupon = await Coupon.findOneAndUpdate({
    code: normalizeCode(code),
    status: "active",
    expiresAt: {
      $gt: new Date()
    },
    $expr: {
      $and: [
        {
          $lte: [
            {
              $ifNull: ["$minTotal", 0]
            },
            total
          ]
        },
        {
          $or: [
            {
              $eq: [
                {
                  $ifNull: ["$usageLimit", 0]
                },
                0
              ]
            },
            {
              $lt: [
                {
                  $add: [
                    {
                      $ifNull: ["$usedCount", 0]
                    },
                    {
                      $ifNull: ["$reservedCount", 0]
                    }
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
    $inc: {
      reservedCount: 1
    }
  }, {
    new: true,
    session
  });

  if(!coupon) {
    throw new Error("Mã giảm giá không hợp lệ, đã hết hạn, hết lượt hoặc chưa đủ giá trị đơn tối thiểu.");
  }

  return {
    coupon,
    amount: discountAmount(coupon, total)
  };
};

module.exports.commit = async (order, session) => {
  const orderId = order?.id || order?._id;
  if(!orderId || !order.publicCouponId || order.publicCouponReservationStatus !== "reserved") {
    return false;
  }

  const reservedOrder = await Order.findOneAndUpdate({
    _id: orderId,
    publicCouponReservationStatus: "reserved"
  }, {
    $set: {
      publicCouponReservationStatus: "used"
    }
  }, {
    new: true,
    session
  });

  if(!reservedOrder) {
    return false;
  }

  const result = await Coupon.updateOne({
    _id: reservedOrder.publicCouponId,
    reservedCount: {
      $gt: 0
    }
  }, {
    $inc: {
      reservedCount: -1,
      usedCount: 1
    }
  }, {
    session
  });

  if(result.modifiedCount !== 1) {
    throw new Error("Không thể xác nhận lượt sử dụng mã giảm giá.");
  }

  return true;
};

module.exports.release = async (order, session) => {
  const orderId = order?.id || order?._id;
  if(!orderId || !order.publicCouponId || order.publicCouponReservationStatus !== "reserved") {
    return false;
  }

  const reservedOrder = await Order.findOneAndUpdate({
    _id: orderId,
    publicCouponReservationStatus: "reserved"
  }, {
    $set: {
      publicCouponReservationStatus: "released"
    }
  }, {
    new: true,
    session
  });

  if(!reservedOrder) {
    return false;
  }

  const result = await Coupon.updateOne({
    _id: reservedOrder.publicCouponId,
    reservedCount: {
      $gt: 0
    }
  }, {
    $inc: {
      reservedCount: -1
    }
  }, {
    session
  });

  if(result.modifiedCount !== 1) {
    throw new Error("Không thể hoàn lại lượt giữ mã giảm giá.");
  }

  return true;
};
