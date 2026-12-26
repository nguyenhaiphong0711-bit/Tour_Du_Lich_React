export {};
const responseHelper = require("../../helpers/response.helper");
const tourHelper = require("../../helpers/tour.helper");
const Tour = require("../../models/tour.model");
const City = require("../../models/city.model");
const departure = require("../../helpers/departure.helper");
const moment = require("moment");

module.exports.cart = async (req: TourRequest, res: TourResponse) => {
  responseHelper.page(req, res, "client/pages/cart", {
    pageTitle: "Giỏ hàng"
  });
}

module.exports.detailPost = async (req: TourRequest, res: TourResponse) => {
  try {
    const cart = req.body;
    if(!Array.isArray(cart) || cart.length > 100) {
      throw new Error();
    }
    const cartDetail: any[] = [];

    for(const item of cart) {
      const tourInfo = await departure.available(item, await tourHelper.bookableFilter());
      if(tourInfo && tourInfo.locations.includes(item.locationFrom)) {
        const cityInfo = await City.findOne({
          _id: item.locationFrom
        });

        if(!cityInfo) {
          continue;
        }
        const quantity = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
        const itemDetail: Record<string, any> = {
          tourId: tourInfo.id,
          ...(tourInfo.departureId ? { departureId: tourInfo.departureId } : {}),
          locationFrom: cityInfo.id,
          checked: item.checked === true,
          quantityAdult: Math.min(quantity(item.quantityAdult), tourInfo.stockAdult),
          quantityChildren: Math.min(quantity(item.quantityChildren), tourInfo.stockChildren),
          quantityBaby: Math.min(quantity(item.quantityBaby), tourInfo.stockBaby),
          avatar: tourInfo.avatar,
          name: tourInfo.name,
          slug: tourInfo.slug,
          departureDate: moment(tourInfo.departureDate)
            .format("DD/MM/YYYY"),
          cityName: cityInfo.name,
          priceNewAdult: tourInfo.priceNewAdult,
          priceNewChildren: tourInfo.priceNewChildren,
          priceNewBaby: tourInfo.priceNewBaby,
          stockAdult: tourInfo.stockAdult,
          stockChildren: tourInfo.stockChildren,
          stockBaby: tourInfo.stockBaby,
        };
        cartDetail.push(itemDetail);
      }
    }

    res.json({
      code: "success",
      message: "Thành công!",
      cart: cartDetail
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}
module.exports.couponPost = async (req: TourRequest, res: TourResponse) => {
  try {
    const schema = require("../../validates/client/order.validate")
      .schema;
    const {
      error,
      value
    } = schema.validate({
      ...req.body,
      fullName: "Khách hàng",
      phone: "0900000000",
      paymentMethod: "money"
    }, {
      convert: false
    });
    if(error || !value.couponCode) {
      throw new Error("Mã giảm giá hoặc giỏ hàng không hợp lệ.");
    }
    let total = 0;
    const reserved = new Map<string, { adult: number; children: number; baby: number }>();
    for(const item of value.items) {
      const tour = await departure.available(item, await tourHelper.bookableFilter());
      if(!tour) {
        throw new Error("Tour không còn mở bán.");
      }
      const inventoryKey = item.departureId || item.tourId;
      const quantities = reserved.get(inventoryKey) || { adult: 0, children: 0, baby: 0 };
      quantities.adult += item.quantityAdult;
      quantities.children += item.quantityChildren;
      quantities.baby += item.quantityBaby;
      if(quantities.adult > tour.stockAdult || quantities.children > tour.stockChildren || quantities.baby > tour.stockBaby) {
        throw new Error("Số lượng hành khách vượt số chỗ còn lại. Vui lòng kiểm tra giỏ hàng.");
      }
      reserved.set(inventoryKey, quantities);
      const prices = [tour.priceNewAdult, tour.priceNewChildren, tour.priceNewBaby];
      if(prices.some(price => !Number.isSafeInteger(price) || price < 0)) {
        throw new Error("Giá tour chưa hợp lệ.");
      }
      total += item.quantityAdult * tour.priceNewAdult + item.quantityChildren * tour
        .priceNewChildren + item.quantityBaby * tour.priceNewBaby;
    }
    if(!Number.isSafeInteger(total) || total <= 0) {
      throw new Error("Tổng giá trị giỏ hàng không hợp lệ.");
    }
    let discount;
    if(value.couponCode.toUpperCase().startsWith("LOY-")) {
      const customer = await require("../../helpers/customer-auth.helper").fromRequest(req);
      const result = await require("../../helpers/loyalty.helper").discount(value.couponCode, customer, total);
      if(!result) {
        throw new Error("Không tìm thấy voucher cá nhân.");
      }
      discount = result.amount;
    } else {
      const customer = await require("../../helpers/customer-auth.helper").fromRequest(req);
      discount = await require("../../helpers/coupon.helper").discount(
        value.couponCode,
        total,
        null,
        customer?.id
      );
    }
    res.json({
      code: "success",
      couponCode: value.couponCode.toUpperCase(),
      subTotal: total,
      discount,
      total: total - discount
    });
  } catch (error) {
    res.status(400)
      .json({
        code: "error",
        message: error.message
      });
  }
};
