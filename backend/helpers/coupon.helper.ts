export {};
const Coupon = require("../models/coupon.model");
const CouponCustomerUsage = require("../models/coupon-customer-usage.model");
const Order = require("../models/order.model");

const normalizeCode = code => String(code || "")
  .trim()
  .toUpperCase();

const discountAmount = (coupon, total) => {
  const discount = Math.floor(total * coupon.percent / 100);
  const maxDiscount = Number(coupon.maxDiscount) || 0;
  return Math.min(total, maxDiscount > 0 ? Math.min(discount, maxDiscount) : discount);
};

const customerUsageFilter = (couponId, customerId) => ({
  couponId: String(couponId),
  customerId: String(customerId)
});

const customerOrderFilter = (couponId, customerId, status) => ({
  publicCouponId: String(couponId),
  customerId: String(customerId),
  publicCouponReservationStatus: status
});

const ensureCustomerUsage = async (couponId, customerId, session) => {
  const filter = customerUsageFilter(couponId, customerId);
  let existingQuery = CouponCustomerUsage.findOne(filter);
  if(session) {
    existingQuery = existingQuery.session(session);
  }
  const existing = await existingQuery;
  if(existing) {
    return existing;
  }

  let usedQuery = Order.countDocuments(customerOrderFilter(couponId, customerId, "used"));
  let reservedQuery = Order.countDocuments(customerOrderFilter(couponId, customerId, "reserved"));
  if(session) {
    usedQuery = usedQuery.session(session);
    reservedQuery = reservedQuery.session(session);
  }
  const [usedCount, reservedCount] = await Promise.all([usedQuery, reservedQuery]);

  try {
    return await CouponCustomerUsage.findOneAndUpdate(filter, {
      $setOnInsert: {
        couponId: String(couponId),
        customerId: String(customerId),
        usedCount,
        reservedCount
      }
    }, {
      upsert: true,
      new: true,
      session
    });
  } catch (error) {
    if(!session && error.code === 11000) {
      return CouponCustomerUsage.findOne(filter);
    }
    throw error;
  }
};

module.exports.prepareCustomerUsage = async (code, customerId) => {
  if(!code || !customerId) {
    return;
  }
  const coupon = await Coupon.findOne({
      code: normalizeCode(code)
    })
    .select("_id");
  if(!coupon) {
    return;
  }
  await ensureCustomerUsage(coupon.id, customerId, null);
};

const requiresClaim = async (coupon, session) => {
  if(coupon.claimable) {
    return true;
  }
  let query = CouponCustomerUsage.exists({
    couponId: String(coupon.id),
    claimedAt: { $exists: true, $ne: null }
  });
  if(session) query = query.session(session);
  return Boolean(await query);
};

module.exports.discount = async (code, total, session, customerId) => {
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
  if(await requiresClaim(coupon, session)) {
    if(!customerId) {
      throw new Error("Vui lòng đăng nhập và lưu voucher vào tài khoản trước khi dùng.");
    }
    let claimQuery = CouponCustomerUsage.findOne({
      ...customerUsageFilter(coupon.id, customerId),
      claimedAt: { $exists: true, $ne: null }
    }).select("_id");
    if(session) claimQuery = claimQuery.session(session);
    if(!await claimQuery) {
      throw new Error("Bạn cần lưu voucher vào tài khoản trước khi dùng.");
    }
  }
  return discountAmount(coupon, total);
};

module.exports.reserve = async (code, total, session, customerId) => {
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

  if(await requiresClaim(coupon, session)) {
    if(!customerId) {
      throw new Error("Vui lòng đăng nhập và lưu voucher vào tài khoản trước khi dùng.");
    }
    const claim = await CouponCustomerUsage.findOne({
      ...customerUsageFilter(coupon.id, customerId),
      claimedAt: { $exists: true, $ne: null }
    }).session(session);
    if(!claim) {
      throw new Error("Bạn cần lưu voucher vào tài khoản trước khi dùng.");
    }
  }

  const perCustomerLimit = Number(coupon.perCustomerLimit) || 0;
  if(perCustomerLimit > 0 && !customerId) {
    throw new Error("Mã giảm giá này yêu cầu khách hàng đăng nhập để kiểm tra giới hạn tài khoản.");
  }

  if(customerId) {
    const filter = customerUsageFilter(coupon.id, customerId);
    let usageFilter: any = filter;
    if(perCustomerLimit > 0) {
      usageFilter = {
        ...filter,
        $expr: {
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
            perCustomerLimit
          ]
        }
      };
    }

    let usage = await CouponCustomerUsage.findOneAndUpdate(usageFilter, {
      $inc: {
        reservedCount: 1
      }
    }, {
      new: true,
      session
    });

    if(!usage) {
      await ensureCustomerUsage(coupon.id, customerId, session);
      usage = await CouponCustomerUsage.findOneAndUpdate(usageFilter, {
        $inc: {
          reservedCount: 1
        }
      }, {
        new: true,
        session
      });
    }

    if(!usage) {
      throw new Error("Mã này đã đạt số lượt tối đa cho tài khoản của bạn.");
    }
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

  if(reservedOrder.customerId) {
    const filter = customerUsageFilter(reservedOrder.publicCouponId, reservedOrder.customerId);
    let query = CouponCustomerUsage.findOne(filter);
    if(session) {
      query = query.session(session);
    }
    const existingUsage = await query;
    if(existingUsage) {
      const usageResult = await CouponCustomerUsage.updateOne({
        ...filter,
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
      if(usageResult.modifiedCount !== 1) {
        throw new Error("Không thể xác nhận lượt voucher của tài khoản.");
      }
    } else {
      await ensureCustomerUsage(reservedOrder.publicCouponId, reservedOrder.customerId, session);
    }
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

  if(reservedOrder.customerId) {
    const filter = customerUsageFilter(reservedOrder.publicCouponId, reservedOrder.customerId);
    let query = CouponCustomerUsage.findOne(filter);
    if(session) {
      query = query.session(session);
    }
    const existingUsage = await query;
    if(existingUsage) {
      const usageResult = await CouponCustomerUsage.updateOne({
        ...filter,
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
      if(usageResult.modifiedCount !== 1) {
        throw new Error("Không thể hoàn lại lượt voucher của tài khoản.");
      }
    } else {
      await ensureCustomerUsage(reservedOrder.publicCouponId, reservedOrder.customerId, session);
    }
  }

  return true;
};
