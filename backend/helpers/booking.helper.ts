export {};
const mongoose = require("mongoose");
const Tour = require("../models/tour.model");
const Order = require("../models/order.model");
const City = require("../models/city.model");
const operations = require("./operations.helper");
const departureHelper = require("./departure.helper");
const {
  generateRandomNumber
} = require("./generate.helper");
const categoryHelper = require("./category.helper");
const couponHelper = require("./coupon.helper");
const {
  schema
} = require("../validates/client/order.validate");

module.exports.create = async (body, metadata: { source?: string; createdBy?: string; bookingRequestKey?: string; customerId?: string; customerEmail?: string; quoteId?: string; expectedPriceAdult?: number; reservedInventory?: boolean } = {}) => {
  const {
    error,
    value
  } = schema.validate(body, {
    convert: false
  });
  if(error) {
    throw new Error(
      "Thông tin đặt tour không hợp lệ. Kiểm tra số lượng, số điện thoại và phương thức thanh toán."
    );
  }
  await module.exports.releaseExpired();
  const visibleIds = await categoryHelper.visibleIds();
  if(value.couponCode && !value.couponCode.trim().toUpperCase().startsWith("LOY-")) {
    await couponHelper.prepareCustomerUsage(value.couponCode, metadata.customerId);
  }
  return mongoose.connection.transaction(async session => {
    const Request = require("../models/travel-request.model");
    let quote = null;
    if(metadata.quoteId) {
      quote = await Request.findOneAndUpdate({
        _id: metadata.quoteId, customerId: metadata.customerId, kind: "quote", status: "quoted"
      }, { $set: { status: "booked" } }, { new: true, session });
      const item = value.items[0];
      if(!quote || value.items.length !== 1 || item.tourId !== quote.tourId ||
        (item.departureId || "") !== (quote.departureId || "") || item.locationFrom !== quote.locationFrom ||
        item.quantityAdult !== quote.guests || item.quantityChildren || item.quantityBaby) {
        throw new Error("Báo giá không khớp hoặc đã được sử dụng.");
      }
    }
    const items: any[] = [];
    let subTotal = 0;
    for(const item of value.items) {
      const city = await City.findById(item.locationFrom)
        .session(session);
      if(!city) {
        throw new Error("Điểm khởi hành không tồn tại.");
      }
      const inventoryFilter = { category: { $in: visibleIds }, deleted: false, status: "active" };
      const tour = metadata.reservedInventory
        ? await departureHelper.available(item, inventoryFilter, session)
        : await departureHelper.reserve(item, inventoryFilter, session);
      if(!tour) {
        throw new Error(
          "Tour đã hết chỗ, ngừng hoạt động, quá ngày đi hoặc không có điểm khởi hành đã chọn."
        );
      }
      if(metadata.expectedPriceAdult !== undefined && tour.priceNewAdult !== metadata.expectedPriceAdult) {
        throw new Error("Giá tour đã thay đổi sau khi lập báo giá. Hãy lập báo giá mới.");
      }
      const prices: any[] = quote ? [quote.amount, 0, 0] :
        [tour.priceNewAdult, tour.priceNewChildren, tour.priceNewBaby];
      if(prices.some(price => !Number.isSafeInteger(price) || price < 0)) {
        throw new Error("Giá tour chưa hợp lệ.");
      }
      subTotal += item.quantityAdult * prices[0] + item.quantityChildren * prices[1] +
        item.quantityBaby * prices[2];
      items.push({
        ...item,
        priceNewAdult: prices[0],
        priceNewChildren: prices[1],
        priceNewBaby: prices[2],
        departureDate: tour.departureDate,
        name: tour.name,
        avatar: tour.avatar,
        slug: tour.slug,
        cityName: city.name
      });
    }
    if(!Number.isSafeInteger(subTotal) || subTotal <= 0) {
      throw new Error("Tổng giá trị đơn hàng không hợp lệ.");
    }
    const customer = metadata.customerId ? { id: metadata.customerId } : null;
    const loyalty = require("./loyalty.helper");
    const personal = value.couponCode?.toUpperCase().startsWith("LOY-");
    const voucher = personal ? await loyalty.discount(value.couponCode, customer, subTotal, session) : null;
    if(personal && !voucher) {
      throw new Error("Không tìm thấy voucher cá nhân.");
    }
    const campaignCoupon = voucher ? null : await couponHelper.reserve(value.couponCode, subTotal, session, metadata.customerId);
    const discount = voucher ? voucher.amount : campaignCoupon?.amount || 0;
    if(discount >= subTotal && ["vnpay", "zalopay"].includes(value.paymentMethod)) {
      throw new Error("Đơn miễn phí vui lòng chọn thanh toán tiền mặt.");
    }
    if(value.paymentPlan === "deposit" && !items.every(item =>
      item.departureDate && +new Date(item.departureDate) - Date.now() >= 7 * 86400000
    )) {
      throw new Error("Đặt cọc yêu cầu khởi hành cách ít nhất 7 ngày.");
    }
    const firstDeparture = Math.min(...items.map(item => +new Date(item.departureDate)));
    const orders = await Order.create([{
      ...(metadata.source === "phone" || metadata.source === "waitlist" ? {
        source: metadata.source,
        createdBy: metadata.createdBy,
        bookingRequestKey: metadata.bookingRequestKey
      } : {}),
      customerId: metadata.customerId,
      email: metadata.customerEmail || value.email,
      reminderOptIn: !!value.email && !!value.reminderOptIn,
      fullName: value.fullName,
      phone: value.phone,
      note: value.note,
      customItinerary: quote?.itinerary || "",
      paymentMethod: value.paymentMethod,
      paymentPlan: value.paymentPlan || "full",
      balanceDueAt: value.paymentPlan === "deposit" ? new Date(firstDeparture - 3 * 86400000) : undefined,
      code: "OD" + generateRandomNumber(16),
      items,
      subTotal,
      discount,
      total: subTotal - discount,
      couponCode: value.couponCode?.toUpperCase(),
      publicCouponId: campaignCoupon?.coupon.id || "",
      publicCouponReservationStatus: campaignCoupon ? "reserved" : "",
      reservationExpiresAt: ["vnpay", "zalopay"].includes(value.paymentMethod) ?
        new Date(Date.now() + 30 * 60 * 1000) : undefined
    }], {
      session
    });
    if(quote) {
      await Request.updateOne({ _id: quote.id }, { $set: { resultOrderId: orders[0].id } }, { session });
    }
    if(voucher) {
      await loyalty.use(voucher.voucher, orders[0].id, session);
    }
    await operations.audit("order.created", metadata.createdBy || "website", orders[0].id, "", session);
    await operations.notify(orders[0], "created", session);
    return orders[0];
  });
};

module.exports.release = async (order, session) => {
  if(order.stockReleased) {
    return;
  }
  for(const item of order.items) {
    const inventory = item.departureId ? require("../models/departure.model") : Tour;
    await inventory.updateOne({
      _id: item.departureId || item.tourId
    }, {
      $inc: {
        stockAdult: Number(item.quantityAdult) || 0,
        stockChildren: Number(item.quantityChildren) || 0,
        stockBaby: Number(item.quantityBaby) || 0
      }
    }, {
      session
    });
    await require("./waitlist.helper").promoteForItem(item, session);
  }
  order.stockReleased = true;
};

module.exports.releaseExpired = async () => {
  const orders = await Order.find({
      status: "initial",
      paymentStatus: "unpaid",
      stockReleased: {
        $ne: true
      },
      paidAmount: { $in: [0, null] },
      reservationExpiresAt: {
        $lte: new Date()
      }
    })
    .select("_id")
    .limit(100);
  for(const item of orders) {
    await mongoose.connection.transaction(async session => {
      const order = await Order.findOne({
          _id: item.id,
          status: "initial",
          paymentStatus: "unpaid",
          stockReleased: {
            $ne: true
          },
          paidAmount: { $in: [0, null] },
          reservationExpiresAt: {
            $lte: new Date()
          }
        })
        .session(session);
      if(!order) {
        return;
      }
      await module.exports.release(order, session);
      order.status = "cancel";
      await order.save({
        session
      });
      await require("./loyalty.helper").release(order.id, session);
      await couponHelper.release(order, session);
    });
  }
};
