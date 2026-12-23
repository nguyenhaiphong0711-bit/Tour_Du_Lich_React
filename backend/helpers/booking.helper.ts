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

module.exports.create = async (body, metadata: { source?: string; createdBy?: string; bookingRequestKey?: string; customerId?: string; customerEmail?: string } = {}) => {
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
  return mongoose.connection.transaction(async session => {
    const items: any[] = [];
    let subTotal = 0;
    for(const item of value.items) {
      const city = await City.findById(item.locationFrom)
        .session(session);
      if(!city) {
        throw new Error("Điểm khởi hành không tồn tại.");
      }
      const tour = await departureHelper.reserve(item, {
        category: { $in: visibleIds }, deleted: false, status: "active"
      }, session);
      if(!tour) {
        throw new Error(
          "Tour đã hết chỗ, ngừng hoạt động, quá ngày đi hoặc không có điểm khởi hành đã chọn."
        );
      }
      const prices: any[] = [tour.priceNewAdult, tour.priceNewChildren, tour.priceNewBaby];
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
    const discount = voucher ? voucher.amount : await couponHelper.discount(value.couponCode, subTotal, session);
    if(discount >= subTotal && ["vnpay", "zalopay"].includes(value.paymentMethod)) {
      throw new Error("Đơn miễn phí vui lòng chọn thanh toán tiền mặt.");
    }
    const orders = await Order.create([{
      ...(metadata.source === "phone" ? {
        source: "phone",
        createdBy: metadata.createdBy,
        bookingRequestKey: metadata.bookingRequestKey
      } : {}),
      customerId: metadata.customerId,
      email: metadata.customerEmail || value.email,
      reminderOptIn: !!value.email && !!value.reminderOptIn,
      fullName: value.fullName,
      phone: value.phone,
      note: value.note,
      paymentMethod: value.paymentMethod,
      code: "OD" + generateRandomNumber(16),
      items,
      subTotal,
      discount,
      total: subTotal - discount,
      couponCode: value.couponCode?.toUpperCase(),
      reservationExpiresAt: ["vnpay", "zalopay"].includes(value.paymentMethod) ?
        new Date(Date.now() + 30 * 60 * 1000) : undefined
    }], {
      session
    });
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
    });
  }
};
