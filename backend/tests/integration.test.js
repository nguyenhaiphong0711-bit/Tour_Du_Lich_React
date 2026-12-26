const {
  test,
  before,
  after,
  beforeEach
} = require("node:test");
const assert = require("node:assert/strict");
const {
  MongoMemoryReplSet
} = require("mongodb-memory-server");
const mongoose = require("mongoose");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
process.env.JWT_SECRET = "local-test-secret-with-more-than-32-characters";
process.env.VNPAY_SECRET = "local-vnpay-test";
process.env.VNPAY_TMNCODE = "TEST";
process.env.ZALOPAY_KEY2 = "local-zalopay-test";
process.env.ZALOPAY_APPID = "1234";
const app = require("../app");
const apiApp = require("../src/app").createApp();
const Tour = require("../models/tour.model");
const Category = require("../models/category.model");
const City = require("../models/city.model");
const Order = require("../models/order.model");
const Payment = require("../models/payment.model");
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const ForgotPassword = require("../models/forgot-password.model");
const Coupon = require("../models/coupon.model");
const CouponCustomerUsage = require("../models/coupon-customer-usage.model");
const Customer = require("../models/customer-account.model");
const booking = require("../helpers/booking.helper");
const payment = require("../helpers/payment.helper");
const categories = require("../helpers/category.helper");
const {
  permissionList
} = require("../config/variable.config");
let mongo, dbPath, city, root, child, leaf, tour, account, cookie, customer, customerCookie;
const payload = (overrides = {}) => ({
  fullName: "Khách kiểm thử",
  phone: "0901234567",
  note: "",
  paymentMethod: "vnpay",
  items: [{
    tourId: tour.id,
    locationFrom: city.id,
    quantityAdult: 1,
    quantityChildren: 0,
    quantityBaby: 0,
  }, ],
  ...overrides,
});
const token = (user) =>
  `token=${jwt.sign({ id: user.id, email: user.email, tokenVersion: user.tokenVersion || 0, purpose: "login" }, process.env.JWT_SECRET)}`;

before(async () => {
  dbPath = require("node:fs")
    .mkdtempSync(
      require("node:path")
      .join(process.cwd(), ".test-db-"),
    );
  mongo = await MongoMemoryReplSet.create({
    instanceOpts: [{
      dbPath
    }],
    replSet: {
      count: 1,
      args: ["--nounixsocket"]
    },
    binary: {
      version: "7.0.24"
    },
  });
  await mongoose.connect(mongo.getUri());
  await Promise.all(
    Object.values(mongoose.models)
    .map((model) => model.init()),
  );
});
after(async () => {
  await mongoose.disconnect();
  if(mongo) {
    await mongo.stop();
  }
  if(dbPath) {
    require("node:fs")
      .rmSync(dbPath, {
        recursive: true,
        force: true
      });
  }
});
beforeEach(async () => {
  await Promise.all(
    Object.values(mongoose.models)
    .map((model) => model.deleteMany({})),
  );
  city = await City.create({
    name: "Hà Nội"
  });
  root = await Category.create({
    name: "Hành trình Việt",
    parent: "",
    status: "active",
    position: 2,
  });
  child = await Category.create({
    name: "Miền Bắc",
    parent: root.id,
    status: "active",
  });
  leaf = await Category.create({
    name: "Hà Giang",
    parent: child.id,
    status: "active",
  });
  tour = await Tour.create({
    name: "Khám phá Hà Giang",
    category: leaf.id,
    status: "active",
    departureDate: new Date(Date.now() + 10 * 86400000),
    locations: [city.id],
    stockAdult: 2,
    stockChildren: 2,
    stockBaby: 2,
    priceAdult: 1200000,
    priceNewAdult: 1000000,
    priceChildren: 600000,
    priceNewChildren: 500000,
    priceBaby: 0,
    priceNewBaby: 0,
    images: ["https://example.com/old.jpg"],
    schedules: [],
    position: 1,
  });
  customer = await Customer.create({ email: "integration-customer@example.com", fullName: "Khách kiểm thử", phone: "0901234567" });
  customerCookie = "customer_token=" + require("../helpers/customer-auth.helper").sign(customer);
  const role = await Role.create({
    name: "Quản trị",
    permissions: permissionList.map((item) => item.value),
  });
  account = await Account.create({
    fullName: "Nguyễn Hải Phong",
    email: "admin@example.com",
    password: await bcrypt.hash("Admin123!", 4),
    status: "active",
    role: role.id,
  });
  cookie = token(account);
});

test("Đặt tour hợp lệ lưu giá server và trừ đúng chỗ", async () => {
  const response = await request(app)
    .post("/order/create")
    .set("Cookie", customerCookie)
    .send(payload());
  assert.equal(response.body.code, "success");
  const order = await Order.findOne();
  assert.equal(order.total, 1000000);
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 1);
  assert.equal(order.items[0].cityName, "Hà Nội");
});
test("Số lượng âm, số lẻ, đơn rỗng và phương thức giả bị từ chối", async () => {
  for(const bad of [-3, 0.5, "1"]) {
    const body = payload();
    body.items[0].quantityAdult = bad;
    const response = await request(app)
      .post("/order/create")
      .set("Cookie", customerCookie)
      .send(body);
    assert.equal(response.status, 400);
  }
  assert.equal(
    (
      await request(app)
      .post("/order/create")
      .set("Cookie", customerCookie)
      .send(payload({
        items: []
      }))
    )
    .status,
    400,
  );
  assert.equal(
    (
      await request(app)
      .post("/order/create")
      .set("Cookie", customerCookie)
      .send(payload({
        paymentMethod: "fake"
      }))
    )
    .status,
    400,
  );
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 2);
});
test("Hai đơn đồng thời không bán vượt số chỗ", async () => {
  await Tour.updateOne({
    _id: tour.id
  }, {
    stockAdult: 1
  });
  const results = await Promise.allSettled([
    booking.create(payload()),
    booking.create(payload()),
  ]);
  assert.equal(results.filter((item) => item.status === "fulfilled")
    .length, 1);
  assert.equal(await Order.countDocuments(), 1);
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 0);
});
test("Tour thứ hai không hợp lệ làm rollback toàn bộ chỗ", async () => {
  const body = payload();
  body.items.push({
    ...body.items[0],
    tourId: new mongoose.Types.ObjectId()
      .toString(),
  });
  await assert.rejects(booking.create(body));
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 2);
  assert.equal(await Order.countDocuments(), 0);
});
test("Không đặt được tour sai điểm đi, đã qua ngày hoặc danh mục bị ẩn", async () => {
  const other = await City.create({
    name: "Huế"
  });
  const body = payload();
  body.items[0].locationFrom = other.id;
  await assert.rejects(booking.create(body));
  await Tour.updateOne({
    _id: tour.id
  }, {
    departureDate: new Date(Date.now() - 86400000)
  }, );
  await assert.rejects(booking.create(payload()));
  await Tour.updateOne({
    _id: tour.id
  }, {
    departureDate: new Date(Date.now() + 86400000)
  }, );
  await Category.updateOne({
    _id: root.id
  }, {
    status: "inactive"
  });
  await assert.rejects(booking.create(payload()));
});
test("Hết hạn giữ chỗ hoàn một lần và chuyển đơn sang hủy", async () => {
  const order = await booking.create(payload());
  await Order.updateOne({
    _id: order.id
  }, {
    reservationExpiresAt: new Date(Date.now() - 1000)
  }, );
  await Promise.all([booking.releaseExpired(), booking.releaseExpired()]);
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 2);
  assert.equal((await Order.findById(order.id))
    .status, "cancel");
});
const attempt = async (order) =>
  Payment.create({
    reference: crypto.randomUUID(),
    orderId: order.id,
    provider: "vnpay",
    amount: order.total,
  });
const vnpQuery = (record, extra = {}) => {
  const query = {
    vnp_TmnCode: "TEST",
    vnp_TxnRef: record.reference,
    vnp_Amount: String(record.amount * 100),
    vnp_ResponseCode: "00",
    vnp_TransactionStatus: "00",
    vnp_TransactionNo: "123456",
    ...extra,
  };
  return {
    ...query,
    vnp_SecureHash: payment.signVNPay(query)
  };
};
test("VNPay thất bại có chữ ký hợp lệ không đánh dấu paid", async () => {
  const order = await booking.create(payload()),
    record = await attempt(order);
  const response = await request(app)
    .get("/order/payment-vnpay-ipn")
    .query(
      vnpQuery(record, {
        vnp_ResponseCode: "24",
        vnp_TransactionStatus: "02"
      }),
    );
  assert.equal(response.body.RspCode, "00");
  assert.equal((await Order.findById(order.id))
    .paymentStatus, "unpaid");
});
test("VNPay từ chối chữ ký sai và số tiền sai", async () => {
  const order = await booking.create(payload()),
    record = await attempt(order);
  assert.equal(
    (
      await request(app)
      .get("/order/payment-vnpay-ipn")
      .query({
        ...vnpQuery(record),
        vnp_SecureHash: "fake"
      })
    )
    .body.RspCode,
    "97",
  );
  assert.equal(
    (
      await request(app)
      .get("/order/payment-vnpay-ipn")
      .query(vnpQuery(record, {
        vnp_Amount: "100"
      }))
    )
    .body.RspCode,
    "04",
  );
  assert.equal((await Order.findById(order.id))
    .paymentStatus, "unpaid");
});
test("Callback lặp được ghi nhận một lần; đơn paid không hết hạn", async () => {
  const order = await booking.create(payload()),
    record = await attempt(order);
  const first = await request(app)
    .get("/order/payment-vnpay-ipn")
    .query(vnpQuery(record));
  const second = await request(app)
    .get("/order/payment-vnpay-ipn")
    .query(vnpQuery(record));
  assert.equal(first.body.RspCode, "00");
  assert.equal(second.body.RspCode, "02");
  await Order.updateOne({
    _id: order.id
  }, {
    reservationExpiresAt: new Date(0)
  }, );
  await booking.releaseExpired();
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 1);
  assert.equal((await Order.findById(order.id))
    .paymentReview, false);
});
test("Thanh toán đến sau khi hết hạn cần đối soát, không giữ chỗ lại", async () => {
  const order = await booking.create(payload()),
    record = await attempt(order);
  await Order.updateOne({
    _id: order.id
  }, {
    reservationExpiresAt: new Date(0)
  }, );
  await booking.releaseExpired();
  await payment.settle("vnpay", record.reference, record.amount, true, "123");
  const saved = await Order.findById(order.id);
  assert.equal(saved.paymentReview, true);
  assert.equal(saved.status, "cancel");
  assert.equal(saved.paymentStatus, "paid");
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 2);
});
test("ZaloPay kiểm tra MAC, app_id và số tiền", async () => {
  const order = await booking.create(payload({
    paymentMethod: "zalopay"
  }));
  const record = await Payment.create({
    reference: "261127_test",
    orderId: order.id,
    provider: "zalopay",
    amount: order.total,
  });
  const data = JSON.stringify({
    app_id: 1234,
    app_trans_id: record.reference,
    amount: order.total,
    zp_trans_id: 1,
  });
  assert.equal(
    (
      await request(app)
      .post("/order/payment-zalopay-result")
      .send({
        data,
        mac: "bad"
      })
    )
    .body.return_code,
    -1,
  );
  const mac = crypto
    .createHmac("sha256", process.env.ZALOPAY_KEY2)
    .update(data)
    .digest("hex");
  assert.equal(
    (
      await request(app)
      .post("/order/payment-zalopay-result")
      .send({
        data,
        mac
      })
    )
    .body.return_code,
    1,
  );
  assert.equal((await Order.findById(order.id))
    .paymentStatus, "paid");
});
test("API quản trị chặn quyền trước khi nhận tệp", async () => {
  const role = await Role.create({
    name: "Chỉ xem",
    permissions: ["tour-view"],
  });
  account.role = role.id;
  await account.save();
  for(const path of [
      "/admin/category/create",
      "/admin/tour/create",
      "/admin/setting/role/create",
    ]) {
    const response = await request(app)
      .post(path)
      .set("Cookie", cookie)
      .send({
        name: "Bị chặn"
      });
    assert.equal(response.status, 403, path);
  }
  assert.equal(
    (
      await request(app)
      .patch("/admin/tour/change-multi")
      .set("Cookie", cookie)
      .send({
        value: "delete",
        ids: [tour.id]
      })
    )
    .status,
    403,
  );
  assert.equal(
    (
      await request(app)
      .delete(`/admin/tour/destroy/${tour.id}`)
      .set("Cookie", cookie)
    )
    .status,
    403,
  );
});
test("Sửa hồ sơ không cho tự gán quyền; tài khoản thiếu nhóm vẫn render được", async () => {
  await request(app)
    .patch("/admin/profile/edit")
    .set("Cookie", cookie)
    .send({
      fullName: "Tên mới",
      email: account.email,
      phone: "0901234567",
      role: "fake",
      status: "inactive",
      password: "plain",
    });
  const saved = await Account.findById(account.id);
  assert.equal(saved.role, account.role);
  assert.equal(saved.status, "active");
  assert.notEqual(saved.password, "plain");
  saved.role = "";
  await saved.save();
  const response = await request(app)
    .get("/admin/profile/edit")
    .set("Cookie", cookie);
  assert.equal(response.status, 200);
  assert.match(response.text, /Chưa gán nhóm quyền/);
});
test("Khóa tài khoản và đổi mật khẩu vô hiệu hóa token cũ", async () => {
  await Account.updateOne({
    _id: account.id
  }, {
    status: "inactive"
  });
  assert.equal(
    (await request(app)
      .get("/admin/tour/list")
      .set("Cookie", cookie))
    .status,
    302,
  );
  await Account.updateOne({
    _id: account.id
  }, {
    status: "active"
  });
  const result = await request(app)
    .patch("/admin/profile/change-password")
    .set("Cookie", cookie)
    .send({
      password: "NewPassword123!",
      role: "fake"
    });
  assert.equal(result.body.code, "success");
  assert.equal(
    (await request(app)
      .get("/admin/tour/list")
      .set("Cookie", cookie))
    .status,
    302,
  );
});
test("OTP hết hạn bị chặn, OTP đúng dùng một lần và không cấp token đăng nhập", async () => {
  const hash = crypto.createHash("sha256")
    .update("123456")
    .digest("hex");
  await ForgotPassword.create({
    email: account.email,
    otp: hash,
    expireAt: new Date(Date.now() - 10000),
  });
  const expired = await request(app)
    .post("/admin/account/otp-password")
    .send({
      email: account.email,
      otp: "123456"
    });
  assert.equal(expired.body.code, "error");
  await ForgotPassword.deleteMany({});
  await ForgotPassword.create({
    email: account.email,
    otp: hash,
    expireAt: new Date(Date.now() + 60000),
  });
  const result = await request(app)
    .post("/admin/account/otp-password")
    .send({
      email: account.email,
      otp: "123456"
    });
  assert.equal(result.body.code, "success");
  const resetCookie = result.headers["set-cookie"][0].split(";")[0];
  assert.match(resetCookie, /^resetToken=/);
  assert.equal(
    (await request(app)
      .get("/admin/tour/list")
      .set("Cookie", resetCookie))
    .status,
    302,
  );
  assert.equal(
    (
      await request(app)
      .post("/admin/account/otp-password")
      .send({
        email: account.email,
        otp: "123456"
      })
    )
    .body.code,
    "error",
  );
  assert.equal(
    (
      await request(app)
      .post("/admin/account/reset-password")
      .set("Cookie", resetCookie)
      .send({
        password: "ResetPass123!"
      })
    )
    .body.code,
    "success",
  );
  assert.equal(
    (
      await request(app)
      .post("/admin/account/reset-password")
      .set("Cookie", resetCookie)
      .send({
        password: "ResetPass123!"
      })
    )
    .status,
    401,
  );
});
test("Danh mục nhiều cấp không mất con và ngăn vòng lặp", async () => {
  assert.deepEqual(
    (await categories.getCategoryChild(root.id))
    .map((item) => item.id),
    [child.id, leaf.id],
  );
  assert.deepEqual(
    (await categories.getCategoryParent(leaf.id))
    .map((item) => item.id),
    [root.id, child.id, leaf.id],
  );
  await assert.rejects(categories.validateParent(root.id, leaf.id));
});
test("Trang chủ không cần cấu hình, lấy danh mục tùy ý và tour cấp cháu", async () => {
  const response = await request(app)
    .get("/");
  assert.equal(response.status, 200);
  assert.match(response.text, /Hành trình Việt/);
  assert.match(response.text, /Khám phá Hà Giang/);
  await Category.updateOne({
    _id: root.id
  }, {
    status: "inactive"
  });
  const hidden = await request(app)
    .get("/");
  assert.doesNotMatch(hidden.text, /Khám phá Hà Giang/);
  assert.equal(
    (await request(app)
      .get(`/tour/detail/${tour.slug}`))
    .status,
    302,
  );
});
test("Tất cả trang admin render bằng dữ liệu thật", async () => {
  for(const path of [
      "/admin/dashboard",
      "/admin/tour/list",
      "/admin/tour/create",
      `/admin/tour/edit/${tour.id}`,
      "/admin/category/list",
      "/admin/category/create",
      `/admin/category/edit/${leaf.id}`,
      "/admin/tour/trash",
      "/admin/order/list",
      "/admin/user/list",
      "/admin/contact/list",
      "/admin/coupon/list",
      "/admin/setting/list",
      "/admin/setting/website-info",
      "/admin/setting/account-admin/list",
      "/admin/setting/account-admin/create",
      `/admin/setting/account-admin/edit/${account.id}`,
      "/admin/setting/role/list",
      "/admin/setting/role/create",
      `/admin/setting/role/edit/${account.role}`,
    ]) {
    const response = await request(app)
      .get(path)
      .set("Cookie", cookie);
    assert.equal(response.status, 200, path);
  }
});
test("Sửa/xóa ảnh, lọc tour và HTML độc hại", async () => {
  const response = await request(app)
    .patch(`/admin/tour/edit/${tour.id}`)
    .set("Cookie", cookie)
    .field("updatedAt", tour.updatedAt.toISOString())
    .field("name", "Tour mới")
    .field("category", leaf.id)
    .field("status", "active")
    .field("position", "3")
    .field("priceAdult", "1200000")
    .field("priceNewAdult", "1000000")
    .field("stockAdult", "2")
    .field("stockChildren", "2")
    .field("stockBaby", "2")
    .field("locations", JSON.stringify([city.id]))
    .field("departureDate", tour.departureDate.toISOString())
    .field("schedules", "[]")
    .field("clearImages", "true")
    .field(
      "information",
      '<p>Thông tin mới</p><script>alert(1)</script><img src="x" onerror="alert(1)">',
    );
  assert.equal(response.body.code, "success", JSON.stringify(response.body));
  const saved = await Tour.findById(tour.id);
  assert.equal(saved.images.length, 0);
  assert.doesNotMatch(saved.information, /script|onerror/);
  const filtered = await request(app)
    .get("/admin/tour/list?keyword=khongtontai")
    .set("Cookie", cookie);
  assert.doesNotMatch(filtered.text, /Tour mới/);
});
test("Mã giảm giá tính theo server, hết hạn bị từ chối", async () => {
  await Coupon.create({
    code: "HEMOI",
    percent: 20,
    minTotal: 100000,
    maxDiscount: 100000,
    expiresAt: new Date(Date.now() + 60000),
  });
  const order = await booking.create(payload({
    couponCode: "HEMOI"
  }));
  assert.equal(order.discount, 100000);
  assert.equal(order.total, 900000);
  await assert.rejects(booking.create(payload({
    couponCode: "KHONGCO"
  })));
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 1);
});
test("Voucher chiến dịch cần đăng nhập, nhận một lần và dùng sau khi đã lưu", async () => {
  await Coupon.create({
    code: "CLAIM-CAMPAIGN",
    percent: 15,
    minTotal: 0,
    maxDiscount: 200000,
    claimable: true,
    claimLimit: 2,
    claimedCount: 0,
    usageLimit: 0,
    perCustomerLimit: 1,
    expiresAt: new Date(Date.now() + 86400000),
    status: "active"
  });

  await request(app).get("/customer/me").expect(401);
  const account = await request(app)
    .get("/customer/me")
    .set("Cookie", customerCookie)
    .expect(200);
  assert.equal(account.body.data.campaignCoupons[0].canClaim, true);

  const coupon = await Coupon.findOne({ code: "CLAIM-CAMPAIGN" });
  const unclaimedPreview = await request(app)
    .post("/cart/coupon")
    .send({ couponCode: coupon.code, items: payload().items });
  assert.equal(unclaimedPreview.status, 400);
  assert.match(unclaimedPreview.body.message, /lưu voucher vào tài khoản/);
  await assert.rejects(
    () => booking.create(payload({ couponCode: coupon.code }), {
      customerId: customer.id
    }),
    /lưu voucher vào tài khoản/
  );

  await request(app)
    .post("/customer/campaign-coupons/" + coupon.id + "/claim")
    .set("Cookie", customerCookie)
    .expect(200);
  await request(app)
    .post("/customer/campaign-coupons/" + coupon.id + "/claim")
    .set("Cookie", customerCookie)
    .expect(400);
  assert.equal((await Coupon.findById(coupon.id)).claimedCount, 1);

  const otherCustomer = await Customer.create({
    email: "not-owner@example.com",
    fullName: "Khách khác",
    phone: "0900000004"
  });
  const otherCookie = "customer_token=" +
    require("../helpers/customer-auth.helper").sign(otherCustomer);
  await request(app)
    .post("/cart/coupon")
    .set("Cookie", otherCookie)
    .send({ couponCode: coupon.code, items: payload().items })
    .expect(400);

  const claimedPreview = await request(app)
    .post("/cart/coupon")
    .set("Cookie", customerCookie)
    .send({ couponCode: coupon.code, items: payload().items })
    .expect(200);
  assert.equal(claimedPreview.body.discount, 150000);

  const order = await booking.create(payload({ couponCode: coupon.code }), {
    customerId: customer.id
  });
  assert.equal(order.discount, 150000);
  assert.equal(order.publicCouponReservationStatus, "reserved");
  const claim = await CouponCustomerUsage.findOne({
    couponId: coupon.id,
    customerId: customer.id
  });
  assert.ok(claim.claimedAt);
  assert.equal(claim.reservedCount, 1);
});

test("Lượt nhận voucher chiến dịch không vượt hạn mức khi hai khách nhận đồng thời", async () => {
  const coupon = await Coupon.create({
    code: "CLAIM-RACE",
    percent: 10,
    claimable: true,
    claimLimit: 1,
    claimedCount: 0,
    expiresAt: new Date(Date.now() + 86400000),
    status: "active"
  });
  const secondCustomer = await Customer.create({
    email: "second-claim@example.com",
    fullName: "Khách thứ hai",
    phone: "0900000002"
  });
  const secondCookie = "customer_token=" +
    require("../helpers/customer-auth.helper").sign(secondCustomer);

  const responses = await Promise.all([
    request(app)
      .post("/customer/campaign-coupons/" + coupon.id + "/claim")
      .set("Cookie", customerCookie),
    request(app)
      .post("/customer/campaign-coupons/" + coupon.id + "/claim")
      .set("Cookie", secondCookie)
  ]);
  assert.equal(responses.filter(response => response.status === 200).length, 1);
  assert.equal(responses.filter(response => response.status === 400).length, 1);
  assert.equal((await Coupon.findById(coupon.id)).claimedCount, 1);
  assert.equal(await CouponCustomerUsage.countDocuments({
    couponId: coupon.id,
    claimedAt: { $ne: null }
  }), 1);
});

test("Voucher không giới hạn lượt nhận vẫn lưu được; voucher tắt hoặc hết hạn bị từ chối", async () => {
  const unlimited = await Coupon.create({
    code: "CLAIM-UNLIMITED",
    percent: 5,
    claimable: true,
    claimLimit: 0,
    expiresAt: new Date(Date.now() + 86400000),
    status: "active"
  });
  const secondCustomer = await Customer.create({
    email: "unlimited-claim@example.com",
    fullName: "Khách nhận không giới hạn",
    phone: "0900000003"
  });
  const secondCookie = "customer_token=" +
    require("../helpers/customer-auth.helper").sign(secondCustomer);
  await request(app)
    .post("/customer/campaign-coupons/" + unlimited.id + "/claim")
    .set("Cookie", customerCookie)
    .expect(200);
  await request(app)
    .post("/customer/campaign-coupons/" + unlimited.id + "/claim")
    .set("Cookie", secondCookie)
    .expect(200);
  assert.equal((await Coupon.findById(unlimited.id)).claimedCount, 2);

  const inactive = await Coupon.create({
    code: "CLAIM-INACTIVE",
    percent: 5,
    claimable: true,
    expiresAt: new Date(Date.now() + 86400000),
    status: "inactive"
  });
  const expired = await Coupon.create({
    code: "CLAIM-EXPIRED",
    percent: 5,
    claimable: true,
    expiresAt: new Date(Date.now() - 1000),
    status: "active"
  });
  for(const item of [inactive, expired]) {
    await request(app)
      .post("/customer/campaign-coupons/" + item.id + "/claim")
      .set("Cookie", customerCookie)
      .expect(400);
  }
  assert.equal((await Coupon.findById(inactive.id)).claimedCount, 0);
  assert.equal((await Coupon.findById(expired.id)).claimedCount, 0);
});

test("Lịch sử voucher của khách, báo cáo admin và chỉnh sửa an toàn theo lượt đã phát hành", async () => {
  await Tour.updateOne({ _id: tour.id }, { $set: { stockAdult: 8 } });
  const coupon = await Coupon.create({
    code: "FOLLOWUP-CAMPAIGN",
    percent: 10,
    minTotal: 0,
    maxDiscount: 100000,
    usageLimit: 3,
    perCustomerLimit: 0,
    claimable: true,
    claimOpen: true,
    claimLimit: 3,
    expiresAt: new Date(Date.now() + 86400000),
    status: "active"
  });
  const otherCustomer = await Customer.create({
    email: "followup-other@example.com",
    fullName: "=1+1",
    phone: "0900000005"
  });
  const otherCookie = "customer_token=" +
    require("../helpers/customer-auth.helper").sign(otherCustomer);
  await request(app).post("/customer/campaign-coupons/" + coupon.id + "/claim")
    .set("Cookie", customerCookie).expect(200);
  await request(app).post("/customer/campaign-coupons/" + coupon.id + "/claim")
    .set("Cookie", otherCookie).expect(200);

  const firstOrder = await booking.create(payload({ couponCode: coupon.code }), {
    customerId: customer.id
  });
  const secondOrder = await booking.create(payload({ couponCode: coupon.code }), {
    customerId: customer.id
  });
  assert.equal(firstOrder.publicCouponReservationStatus, "reserved");
  assert.equal(secondOrder.publicCouponReservationStatus, "reserved");

  const couponBody = {
    code: coupon.code,
    percent: 10,
    minTotal: 0,
    maxDiscount: 100000,
    usageLimit: 3,
    perCustomerLimit: 0,
    claimable: true,
    claimOpen: true,
    claimLimit: 3,
    expiresAt: new Date(Date.now() + 86400000),
    status: "active"
  };
  await request(app).post("/admin/coupon/save").set("Cookie", cookie)
    .send({ ...couponBody, claimLimit: 1 }).expect(409);
  await request(app).post("/admin/coupon/save").set("Cookie", cookie)
    .send({ ...couponBody, usageLimit: 1 }).expect(409);
  await request(app).post("/admin/coupon/save").set("Cookie", cookie)
    .send({ ...couponBody, percent: 20 }).expect(409);
  await request(app).post("/admin/coupon/save").set("Cookie", cookie)
    .send({ ...couponBody, claimable: false }).expect(409);

  await request(app).post("/admin/coupon/save").set("Cookie", cookie)
    .send({ ...couponBody, claimOpen: false }).expect(200);
  const thirdCustomer = await Customer.create({
    email: "followup-third@example.com",
    fullName: "Khách chưa nhận được",
    phone: "0900000006"
  });
  const thirdCookie = "customer_token=" +
    require("../helpers/customer-auth.helper").sign(thirdCustomer);
  await request(app).post("/customer/campaign-coupons/" + coupon.id + "/claim")
    .set("Cookie", thirdCookie).expect(400);

  const me = (await request(app).get("/customer/me")
    .set("Cookie", customerCookie).expect(200)).body.data;
  assert.equal(me.campaignCoupons.length, 1);
  assert.equal(me.campaignCoupons[0].canUse, true);
  assert.equal(me.campaignCoupons[0].claimOpen, false);
  assert.ok(me.campaignCouponHistory.some(item => item.type === "claimed"));
  assert.ok(me.campaignCouponHistory.some(item => item.type === "reserved"));
  assert.equal((await request(app).get("/customer/me").expect(401)).status, 401);

  const report = await request(apiApp).get("/api/v1/admin/coupon/" + coupon.id + "/claims")
    .set("Cookie", cookie).expect(200);
  assert.equal(report.body.data.total, 2);
  assert.equal(report.body.data.coupon.reservedCount, 2);
  assert.ok(report.body.data.items.some(item => item.email === customer.email));
  await request(apiApp).get("/api/v1/admin/coupon/" + coupon.id + "/claims").expect(401);
  const csv = await request(apiApp).get("/api/v1/admin/coupon/" + coupon.id + "/claims?format=csv")
    .set("Cookie", cookie).expect(200);
  assert.match(csv.headers["content-type"], /text\/csv/);
  assert.match(csv.text, /followup-other@example\.com/);

  assert.ok(csv.text.includes("'=1+1"));
  await request(apiApp).get("/api/v1/admin/coupon/not-an-id/claims")
    .set("Cookie", cookie).expect(400);
  await request(apiApp).get("/api/v1/admin/coupon/000000000000000000000000/claims")
    .set("Cookie", cookie).expect(404);
  await request(apiApp).get("/api/v1/admin/coupon/" + coupon.id + "/claims?page=0")
    .set("Cookie", cookie).expect(400);
  const viewerRole = await Role.create({ name: "Voucher viewer", permissions: ["order-view"] });
  const viewer = await Account.create({
    fullName: "Người xem",
    email: "voucher-viewer@example.com",
    password: await bcrypt.hash("Viewer123!", 4),
    status: "active",
    role: viewerRole.id
  });
  await request(apiApp).get("/api/v1/admin/coupon/" + coupon.id + "/claims")
    .set("Cookie", token(viewer)).expect(403);

  const couponHelper = require("../helpers/coupon.helper");
  for(const orderId of [firstOrder.id, secondOrder.id]) {
    await mongoose.connection.transaction(async session => {
      const order = await Order.findById(orderId).session(session);
      await couponHelper.release(order, session);
    });
  }
  const finalOrder = await booking.create(payload({ couponCode: coupon.code }), {
    customerId: customer.id
  });
  const paymentRecord = await Payment.create({
    reference: "FOLLOWUP-COUPON-PAYMENT",
    orderId: finalOrder.id,
    provider: "vnpay",
    amount: finalOrder.total
  });
  await payment.settle(
    "vnpay", paymentRecord.reference, finalOrder.total, true, "TX-FOLLOWUP-COUPON"
  );
  const finalHistory = (await request(app).get("/customer/me")
    .set("Cookie", customerCookie).expect(200)).body.data.campaignCouponHistory;
  assert.ok(finalHistory.some(item => item.type === "released"));
  assert.ok(finalHistory.some(item => item.type === "used"));
  const updatedReport = (await request(apiApp).get("/api/v1/admin/coupon/" + coupon.id + "/claims")
    .set("Cookie", cookie).expect(200)).body.data;
  const ownerRow = updatedReport.items.find(item => item.email === customer.email);
  assert.equal(ownerRow.usedCount, 1);
  assert.equal(ownerRow.reservedCount, 0);
});

test("Mã giảm giá giới hạn số lượt theo từng tài khoản", async () => {
  await request(app).post("/admin/coupon/save").set("Cookie", cookie).send({
    code: "ACCOUNT-LIMIT",
    percent: 10,
    minTotal: 0,
    maxDiscount: 0,
    usageLimit: 0,
    perCustomerLimit: 1,
    expiresAt: new Date(Date.now() + 86400000),
    status: "active"
  }).expect(200);

  const coupon = await Coupon.findOne({ code: "ACCOUNT-LIMIT" });
  assert.equal(coupon.perCustomerLimit, 1);
  const customerId = customer.id;
  await Tour.updateOne({ _id: tour.id }, { $set: { stockAdult: 5 } });
  const first = await booking.create(payload({
    couponCode: coupon.code
  }), {
    customerId
  });
  await assert.rejects(
    () => booking.create(payload({ couponCode: coupon.code }), { customerId }),
    /số lượt tối đa cho tài khoản/
  );

  let usage = await CouponCustomerUsage.findOne({
    couponId: coupon.id,
    customerId
  });
  assert.equal(usage.usedCount, 0);
  assert.equal(usage.reservedCount, 1);

  const couponHelper = require("../helpers/coupon.helper");
  await mongoose.connection.transaction(async session => {
    const order = await Order.findById(first.id).session(session);
    await couponHelper.release(order, session);
  });
  usage = await CouponCustomerUsage.findOne({
    couponId: coupon.id,
    customerId
  });
  assert.equal(usage.reservedCount, 0);

  const second = await booking.create(payload({
    couponCode: coupon.code
  }), {
    customerId
  });
  const paymentRecord = await Payment.create({
    reference: "ACCOUNT-COUPON-PAYMENT",
    orderId: second.id,
    provider: "vnpay",
    amount: second.total
  });
  await payment.settle(
    "vnpay", paymentRecord.reference, second.total, true, "TX-ACCOUNT-COUPON"
  );
  usage = await CouponCustomerUsage.findOne({
    couponId: coupon.id,
    customerId
  });
  assert.equal(usage.usedCount, 1);
  assert.equal(usage.reservedCount, 0);
  await assert.rejects(
    () => booking.create(payload({ couponCode: coupon.code }), { customerId }),
    /số lượt tối đa cho tài khoản/
  );

  const otherCustomerId = new mongoose.Types.ObjectId().toString();
  const other = await booking.create(payload({
    couponCode: coupon.code
  }), {
    customerId: otherCustomerId
  });
  assert.equal(other.publicCouponReservationStatus, "reserved");
});

test("Hai đơn đồng thời của cùng tài khoản không vượt giới hạn voucher", async () => {
  await Coupon.create({
    code: "ACCOUNT-RACE",
    percent: 5,
    minTotal: 0,
    maxDiscount: 0,
    usageLimit: 0,
    perCustomerLimit: 1,
    expiresAt: new Date(Date.now() + 86400000),
    status: "active"
  });

  const attempts = await Promise.allSettled([
    booking.create(payload({ couponCode: "ACCOUNT-RACE" }), { customerId: customer.id }),
    booking.create(payload({ couponCode: "ACCOUNT-RACE" }), { customerId: customer.id })
  ]);
  assert.equal(attempts.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(attempts.filter(result => result.status === "rejected").length, 1);

  const coupon = await Coupon.findOne({ code: "ACCOUNT-RACE" });
  const usage = await CouponCustomerUsage.findOne({
    couponId: coupon.id,
    customerId: customer.id
  });
  assert.equal(usage.reservedCount, 1);
  assert.equal(usage.usedCount, 0);
});

test("Hủy đơn hoàn chỗ một lần; không mở lại đơn đã hủy", async () => {
  const order = await booking.create(payload({
    paymentMethod: "money"
  }));
  const body = {
    fullName: order.fullName,
    phone: order.phone,
    note: "",
    paymentMethod: "money",
    paymentStatus: "unpaid",
    status: "cancel",
  };
  for(let i = 0; i < 2; i++) {
    assert.equal(
      (
        await request(app)
        .patch(`/admin/order/edit/${order.id}`)
        .set("Cookie", cookie)
        .send(body)
      )
      .body.code,
      "success",
    );
  }
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 2);
  assert.equal(
    (
      await request(app)
      .patch(`/admin/order/edit/${order.id}`)
      .set("Cookie", cookie)
      .send({
        ...body,
        status: "initial"
      })
    )
    .status,
    400,
  );
});
test("Email và mã đơn có unique index", async () => {
  await assert.rejects(
    Account.create({
      fullName: "Trùng",
      email: account.email,
      password: "x",
      status: "active",
    }),
    (error) => error.code === 11000,
  );
});

test("Biểu mẫu cũ không được ghi đè số chỗ vừa có khách đặt", async () => {
  await booking.create(payload());
  const response = await request(app)
    .patch(`/admin/tour/edit/${tour.id}`)
    .set("Cookie", cookie)
    .field("updatedAt", tour.updatedAt.toISOString())
    .field("name", tour.name)
    .field("category", leaf.id)
    .field("status", "active")
    .field("priceAdult", "1200000")
    .field("priceNewAdult", "1000000")
    .field("stockAdult", "2")
    .field("locations", JSON.stringify([city.id]))
    .field("departureDate", tour.departureDate.toISOString())
    .field("schedules", "[]");
  assert.equal(response.status, 409);
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 1);
});
test("Tạo/sửa/xóa danh mục, xóa/khôi phục tour phản ánh ra phía khách", async () => {
  const created = await request(app)
    .post("/admin/category/create")
    .set("Cookie", cookie)
    .field("name", "Danh mục mới")
    .field("parent", "")
    .field("status", "active")
    .field("position", "9")
    .field("description", "<p>Nội dung</p>");
  assert.equal(created.body.code, "success");
  const category = await Category.findOne({
    name: "Danh mục mới"
  });
  const edited = await request(app)
    .patch(`/admin/category/edit/${category.id}`)
    .set("Cookie", cookie)
    .field("name", "Danh mục đổi tên")
    .field("parent", "")
    .field("status", "active")
    .field("position", "9")
    .field("description", "");
  assert.equal(edited.body.code, "success");
  assert.match((await request(app)
      .get("/"))
    .text, /Danh mục đổi tên/);
  assert.equal(
    (
      await request(app)
      .patch(`/admin/category/delete/${category.id}`)
      .set("Cookie", cookie)
    )
    .body.code,
    "success",
  );
  assert.doesNotMatch((await request(app)
      .get("/"))
    .text, /Danh mục đổi tên/);
  assert.equal(
    (
      await request(app)
      .patch(`/admin/tour/delete/${tour.id}`)
      .set("Cookie", cookie)
    )
    .body.code,
    "success",
  );
  assert.equal(
    (await request(app)
      .get(`/tour/detail/${tour.slug}`))
    .status,
    302,
  );
  assert.equal(
    (
      await request(app)
      .patch(`/admin/tour/undo/${tour.id}`)
      .set("Cookie", cookie)
    )
    .body.code,
    "success",
  );
  assert.equal(
    (await request(app)
      .get(`/tour/detail/${tour.slug}`))
    .status,
    200,
  );
});
test("Dashboard không tính doanh thu đơn chưa trả hoặc đã hủy", async () => {
  await booking.create(payload());
  const paid = await booking.create(payload({
    paymentMethod: "money"
  }));
  await Order.updateOne({
    _id: paid.id
  }, {
    paymentStatus: "paid"
  });
  const response = await request(app)
    .get("/admin/dashboard")
    .set("Cookie", cookie);
  assert.equal(response.status, 200);
  assert.match(response.text, /Doanh thu đã thanh toán/);
  assert.match(response.text, /1\.000\.000/);
  assert.doesNotMatch(response.text, /2\.000\.000/);
});

test("Trang danh mục, tìm kiếm, giỏ hàng và chi tiết đơn render đúng", async () => {
  const order = await booking.create(payload({
    paymentMethod: "money"
  }));
  for(const path of [
      "/cart",
      "/search",
      `/category/${root.slug}`,
      `/tour/detail/${tour.slug}`,
      `/order/success?orderCode=${order.code}&phone=${order.phone}`,
      `/admin/order/edit/${order.id}`,
    ]) {
    const response = await request(app)
      .get(path)
      .set("Cookie", cookie);
    assert.equal(response.status, 200, path);
  }
});
test("Xóa tài khoản, nhóm quyền và đăng ký nhận tin có API thật", async () => {
  const other = await Account.create({
    fullName: "Nhân viên",
    email: "staff@example.com",
    password: "hash",
    status: "active",
  });
  assert.equal(
    (
      await request(app)
      .patch(`/admin/setting/account-admin/delete/${account.id}`)
      .set("Cookie", cookie)
    )
    .status,
    400,
  );
  assert.equal(
    (
      await request(app)
      .patch(`/admin/setting/account-admin/delete/${other.id}`)
      .set("Cookie", cookie)
    )
    .body.code,
    "success",
  );
  assert.equal((await Account.findById(other.id))
    .deleted, true);
  assert.equal(
    (
      await request(app)
      .patch(`/admin/setting/role/delete/${account.role}`)
      .set("Cookie", cookie)
    )
    .status,
    400,
  );
  const unused = await Role.create({
    name: "Nhóm chưa dùng",
    permissions: []
  });
  assert.equal(
    (
      await request(app)
      .patch(`/admin/setting/role/delete/${unused.id}`)
      .set("Cookie", cookie)
    )
    .body.code,
    "success",
  );
  const Contact = require("../models/contact.model"),
    contact = await Contact.create({
      email: "contact@example.com"
    });
  assert.equal(
    (
      await request(app)
      .patch(`/admin/contact/delete/${contact.id}`)
      .set("Cookie", cookie)
    )
    .body.code,
    "success",
  );
  assert.equal((await Contact.findById(contact.id))
    .deleted, true);
});
test("Cập nhật website không xóa logo cũ khi không tải ảnh; coupon preview dùng giá server",
  async () => {
    const Setting = require("../models/setting-website-info.model");
    await Setting.create({
      websiteName: "Tên cũ",
      logo: "/logo-cu.png"
    });
    const response = await request(app)
      .patch("/admin/setting/website-info")
      .set("Cookie", cookie)
      .field("websiteName", "Tên mới")
      .field("categoryIdSection4", root.id)
      .field("bankName", "Ngân hàng kiểm thử")
      .field("bankAccountName", "Chu Tai Khoan")
      .field("bankAccountNumber", "123456789");
    assert.equal(response.body.code, "success");
    assert.equal((await Setting.findOne())
      .logo, "/logo-cu.png");
    await Coupon.create({
      code: "SALE10",
      percent: 10,
      expiresAt: new Date(Date.now() + 60000),
    });
    const result = await request(app)
      .post("/cart/coupon")
      .send({
        couponCode: "SALE10",
        items: payload()
          .items
      });
    assert.equal(result.body.discount, 100000);
  });
test("Tạo tour từ form admin có thể mở chi tiết phía khách", async () => {
  const response = await request(app)
    .post("/admin/tour/create")
    .set("Cookie", cookie)
    .field("name", "Tour tạo mới")
    .field("category", leaf.id)
    .field("status", "active")
    .field("priceAdult", "1e6")
    .field("priceNewAdult", "900000")
    .field("stockAdult", "10")
    .field("locations", JSON.stringify([city.id]))
    .field("departureDate", tour.departureDate.toISOString())
    .field("schedules", "[]");
  assert.equal(response.body.code, "success", JSON.stringify(response.body));
  const created = await Tour.findOne({
    name: "Tour tạo mới"
  });
  assert.equal(created.priceAdult, 1000000);
  assert.equal(
    (await request(app)
      .get(`/tour/detail/${created.slug}`))
    .status,
    200,
  );
});

test("Tour trong danh mục tạm dừng vẫn sửa được ở admin, không hiện phía khách", async () => {
  await Category.updateOne({
    _id: leaf.id
  }, {
    status: "inactive"
  });
  const response = await request(app)
    .patch(`/admin/tour/edit/${tour.id}`)
    .set("Cookie", cookie)
    .field("updatedAt", tour.updatedAt.toISOString())
    .field("name", "Tour đang chuẩn bị")
    .field("category", leaf.id)
    .field("status", "inactive")
    .field("priceAdult", "1200000")
    .field("priceNewAdult", "1000000")
    .field("stockAdult", "2")
    .field("locations", JSON.stringify([city.id]))
    .field("departureDate", tour.departureDate.toISOString())
    .field("schedules", "[]");
  assert.equal(response.body.code, "success");
  assert.equal((await request(app)
      .get(`/tour/detail/${tour.slug}`))
    .status, 302);
});


test("Đăng nhập cùng origin không bị domain ngrok cũ chặn, origin bên ngoài vẫn bị từ chối",
  async () => {
    const previous = process.env.WEBSITE_DOMAIN;
    process.env.WEBSITE_DOMAIN = "https://old-preview.example.com";
    try {
      for(const host of ["localhost:5000", "127.0.0.1:5000"]) {
        const response = await request(app)
          .post("/admin/account/login")
          .set("Host", host)
          .set("Origin", `http://${host}`)
          .send({
            email: account.email,
            password: "Admin123!"
          });
        assert.equal(response.body.code, "success", JSON.stringify(response.body));
      }
      const external = await request(app)
        .post("/admin/account/login")
        .set("Host", "localhost:5000")
        .set("Origin", "https://untrusted.example.com")
        .send({
          email: account.email,
          password: "Admin123!"
        });
      assert.equal(external.status, 403);
    } finally {
      if(previous === undefined) {
        delete process.env.WEBSITE_DOMAIN;
      } else {
        process.env.WEBSITE_DOMAIN = previous;
      }
    }
  });

const tourFormData = (overrides = {}) => ({
  updatedAt: tour.updatedAt.toISOString(),
  name: tour.name,
  category: leaf.id,
  status: "active",
  priceAdult: "1200000",
  priceNewAdult: "1000000",
  stockAdult: "2",
  stockChildren: "2",
  stockBaby: "2",
  locations: JSON.stringify([city.id]),
  departureDate: tour.departureDate.toISOString(),
  schedules: "[]",
  ...overrides
});
const saveTour = data => {
  let operation = request(app)
    .patch(`/admin/tour/edit/${tour.id}`)
    .set("Cookie", cookie);
  for(const [field, value] of Object.entries(data)) {
    operation = operation.field(field, value);
  }
  return operation;
};

test("Lưu tour liên tiếp giữ ảnh cũ, trả phiên bản mới và từ chối URL ảnh lạ", async () => {
  const first = await saveTour(tourFormData({
    imageOrder: JSON.stringify(tour.images)
  }));
  assert.equal(first.body.code, "success");
  assert.ok(first.body.updatedAt);
  assert.deepEqual(first.body.images, [...tour.images]);
  const second = await saveTour(tourFormData({
    name: "Tên sửa lần hai",
    updatedAt: first.body.updatedAt,
    imageOrder: "[]"
  }));
  assert.equal(second.body.code, "success");
  assert.deepEqual((await Tour.findById(tour.id))
    .images, []);
  const foreign = await saveTour(tourFormData({
    updatedAt: second.body.updatedAt,
    imageOrder: '["https://untrusted.example.com/image.jpg"]'
  }));
  assert.equal(foreign.body.code, "error");
  const saved = await Tour.findById(tour.id);
  assert.deepEqual(saved.images, []);
  assert.equal(saved.name, "Tên sửa lần hai");
  const oversized = await saveTour(tourFormData({
    updatedAt: saved.updatedAt.toISOString(),
    imageOrder: JSON.stringify(Array(11)
      .fill("/image.jpg"))
  }));
  assert.equal(oversized.status, 400);
});
test("Dashboard giữ kín chi tiết khách hàng nếu chỉ có quyền xem thống kê", async () => {
  await booking.create(payload({
    fullName: "Khách hàng riêng tư",
    paymentMethod: "money"
  }));
  await Role.updateOne({
    _id: account.role
  }, {
    permissions: ["dashboard-view"]
  });
  const dashboard = await request(app)
    .get("/admin/dashboard")
    .set("Cookie", cookie);
  assert.equal(dashboard.status, 200);
  assert.doesNotMatch(dashboard.text, /Khách hàng riêng tư|0901234567/);
  assert.match(dashboard.text, /chưa có quyền xem chi tiết đơn hàng/);
});
test("Giao diện danh mục và tour ẩn thao tác không có quyền", async () => {
  await Role.updateOne({
    _id: account.role
  }, {
    permissions: ["category-view", "tour-view", "tour-trash"]
  });
  for(const path of ["/admin/category/list", "/admin/tour/list"]) {
    const response = await request(app)
      .get(path)
      .set("Cookie", cookie);
    assert.equal(response.status, 200);
    assert.doesNotMatch(response.text, /button-delete|change-multi/);
  }
  const trash = await request(app)
    .get("/admin/tour/trash")
    .set("Cookie", cookie);
  assert.doesNotMatch(trash.text, /button-destroy|value="destroy"/);
  assert.match(trash.text, /value="undo"/);
});
test("Admin lọc được tour thuộc danh mục tạm dừng", async () => {
  await Category.updateOne({
    _id: leaf.id
  }, {
    status: "inactive"
  });
  const response = await request(app)
    .get(`/admin/tour/list?category=${leaf.id}`)
    .set("Cookie", cookie);
  assert.equal(response.status, 200);
  assert.match(response.text, new RegExp(`option value="${leaf.id}"`));
  assert.match(response.text, /Khám phá Hà Giang/);
});
test("SMTP lỗi không để lại OTP chặn lần gửi tiếp theo", async () => {
  const mailHelper = require("../helpers/mail.helper");
  const previous = mailHelper.sendMail;
  try {
    mailHelper.sendMail = async () => {
      throw new Error("SMTP unavailable");
    };
    const failed = await request(app)
      .post("/admin/account/forgot-password")
      .send({
        email: account.email
      });
    assert.equal(failed.status, 502);
    assert.equal(await ForgotPassword.countDocuments({
      email: account.email
    }), 0);
    mailHelper.sendMail = async () => ({
      accepted: [account.email]
    });
    const retried = await request(app)
      .post("/admin/account/forgot-password")
      .send({
        email: account.email
      });
    assert.equal(retried.body.code, "success");
    assert.equal(await ForgotPassword.countDocuments({
      email: account.email
    }), 1);
  } finally {
    mailHelper.sendMail = previous;
  }
});
test("Gmail App Password bỏ khoảng trắng theo nhóm trước khi gửi SMTP", async () => {
  const nodemailer = require("nodemailer");
  const mailHelper = require("../helpers/mail.helper");
  const originalTransport = nodemailer.createTransport;
  const originalUser = process.env.GMAIL_USER;
  const originalPass = process.env.GMAIL_PASS;
  let transportOptions;
  let messageOptions;
  process.env.GMAIL_USER = " otp-test@example.com ";
  process.env.GMAIL_PASS = "abcd efgh ijkl mnop";
  nodemailer.createTransport = options => {
    transportOptions = options;
    return {
      sendMail: async message => {
        messageOptions = message;
        return { accepted: [message.to] };
      }
    };
  };
  try {
    await mailHelper.sendMail("guest@example.com", "OTP", "<p>123456</p>");
    assert.equal(transportOptions.auth.user, "otp-test@example.com");
    assert.equal(transportOptions.auth.pass, "abcdefghijklmnop");
    assert.equal(messageOptions.from, "otp-test@example.com");
  } finally {
    nodemailer.createTransport = originalTransport;
    if(originalUser === undefined) delete process.env.GMAIL_USER; else process.env.GMAIL_USER = originalUser;
    if(originalPass === undefined) delete process.env.GMAIL_PASS; else process.env.GMAIL_PASS = originalPass;
  }
});
test("Hai yêu cầu đặt lại mật khẩu đồng thời chỉ có một yêu cầu thành công", async () => {
  const resetToken = jwt.sign({
    id: account.id,
    purpose: "reset",
    tokenVersion: 0
  }, process.env.JWT_SECRET, {
    expiresIn: "10m"
  });
  const responses = await Promise.all(["FirstPass123!", "SecondPass123!"].map(password =>
    request(app)
    .post("/admin/account/reset-password")
    .set("Cookie", `resetToken=${resetToken}`)
    .send({
      password
    })));
  assert.deepEqual(responses.map(item => item.status)
    .sort(), [200, 401]);
  assert.equal((await Account.findById(account.id))
    .tokenVersion, 1);
});
test("Doanh thu theo ngày thanh toán và xác nhận thủ công lưu paidAt", async () => {
  const order = await booking.create(payload({
    paymentMethod: "money"
  }));
  await Order.updateOne({
    _id: order.id
  }, {
    createdAt: new Date(2026, 8, 1)
  });
  const confirmed = await request(app)
    .patch(`/admin/order/edit/${order.id}`)
    .set("Cookie", cookie)
    .send({
      fullName: order.fullName,
      phone: order.phone,
      note: "",
      paymentMethod: "money",
      paymentStatus: "paid",
      status: "done"
    });
  assert.equal(confirmed.body.code, "success");
  assert.ok((await Order.findById(order.id))
    .paidAt);
  await Order.updateOne({
    _id: order.id
  }, {
    paidAt: new Date(2026, 10, 27, 10)
  });
  const chart = await request(app)
    .post("/admin/dashboard/revenue-chart")
    .set("Cookie", cookie)
    .send({
      currentMonth: 11,
      currentYear: 2026,
      prevMonth: 10,
      prevYear: 2026,
      arrayDay: [1, 27]
    });
  assert.deepEqual(chart.body.dataCurrentMonth, [0, 1000000]);
  assert.deepEqual(chart.body.dataPrevMonth, [0, 0]);
});
test("Đơn cũ có địa điểm dạng chữ vẫn mở được, người chỉ xem không thấy nút lưu", async () => {
  const order = await booking.create(payload({
    paymentMethod: "money"
  }));
  await Order.updateOne({
    _id: order.id
  }, {
    $set: {
      "items.0.locationFrom": "Hà Nội"
    }
  });
  await Role.updateOne({
    _id: account.role
  }, {
    permissions: ["order-view"]
  });
  const response = await request(app)
    .get(`/admin/order/edit/${order.id}`)
    .set("Cookie", cookie);
  assert.equal(response.status, 200);
  assert.match(response.text, /order-view-form/);
  assert.doesNotMatch(response.text, /type="submit"/);
});

test("HTML nguy hiểm có sẵn từ dữ liệu cũ được lọc khi hiển thị", async () => {
  const unsafe =
    '<p>Nội dung cũ hợp lệ</p><script>legacyAttack()</script><img src="x" onerror="legacyAttack()">';
  await Tour.updateOne({
    _id: tour.id
  }, {
    information: unsafe,
    schedules: [{
      title: "Ngày 1",
      description: unsafe
    }]
  });
  await Category.updateOne({
    _id: root.id
  }, {
    description: unsafe
  });
  for(const path of [`/tour/detail/${tour.slug}`, `/category/${root.slug}`]) {
    const response = await request(app)
      .get(path);
    assert.equal(response.status, 200);
    assert.match(response.text, /Nội dung cũ hợp lệ/);
    assert.doesNotMatch(response.text, /legacyAttack|onerror=/);
  }
});
test("Xóa ảnh danh mục, hồ sơ và logo dùng cờ riêng, bỏ qua upload vẫn giữ ảnh", async () => {
  const Setting = require("../models/setting-website-info.model");
  await Category.updateOne({
    _id: leaf.id
  }, {
    avatar: "/old-category.jpg"
  });
  let response = await request(app)
    .patch(`/admin/category/edit/${leaf.id}`)
    .set("Cookie", cookie)
    .field("name", leaf.name)
    .field("status", "active")
    .field("parent", child.id)
    .field("clearAvatar", "true");
  assert.equal(response.body.code, "success");
  assert.equal((await Category.findById(leaf.id))
    .avatar, "");
  await Account.updateOne({
    _id: account.id
  }, {
    avatar: "/old-avatar.jpg"
  });
  response = await request(app)
    .patch("/admin/profile/edit")
    .set("Cookie", cookie)
    .field("fullName", account.fullName)
    .field("email", account.email)
    .field("phone", "0901234567")
    .field("clearAvatar", "true");
  assert.equal(response.body.code, "success");
  assert.equal((await Account.findById(account.id))
    .avatar, "");
  await Setting.create({
    websiteName: "Website cũ",
    logo: "/old-logo.jpg",
    favicon: "/old-icon.png"
  });
  response = await request(app)
    .patch("/admin/setting/website-info")
    .set("Cookie", cookie)
    .field("websiteName", "Website mới")
    .field("clearLogo", "true");
  assert.equal(response.body.code, "success");
  const setting = await Setting.findOne();
  assert.equal(setting.logo, "");
  assert.equal(setting.favicon, "/old-icon.png");
});
test("Phân trang khách hàng quá giới hạn được đưa về trang cuối hợp lệ", async () => {
  await booking.create(payload({
    paymentMethod: "money"
  }), { customerId: customer.id, customerEmail: customer.email });
  const response = await request(app)
    .get("/admin/user/list?page=999999999999999999")
    .set("Cookie", cookie);
  assert.equal(response.status, 200);
  assert.match(response.text, /Khách kiểm thử/);
  assert.match(response.text, /Hiển thị 1–1 \/ 1/);
});
test("Xóa hoặc khôi phục bản ghi không tồn tại trả lỗi thay vì thành công giả", async () => {
  const id = new mongoose.Types.ObjectId()
    .toString();
  for(const path of [`/admin/tour/delete/${id}`, `/admin/tour/undo/${id}`,
      `/admin/category/delete/${id}`, `/admin/contact/delete/${id}`,
      `/admin/setting/account-admin/delete/${id}`, `/admin/setting/role/delete/${id}`
    ]) {
    const response = await request(app)
      .patch(path)
      .set("Cookie", cookie);
    assert.equal(response.status, 404, path);
    assert.equal(response.body.code, "error", path);
  }
  assert.equal((await request(app)
      .delete(`/admin/tour/destroy/${id}`)
      .set("Cookie", cookie))
    .status, 404);
});
test("Tài khoản có mã nhóm quyền cũ không hợp lệ vẫn mở được hồ sơ", async () => {
  await Account.updateOne({
    _id: account.id
  }, {
    role: "nhom-cu"
  });
  const response = await request(app)
    .get("/admin/profile/edit")
    .set("Cookie", cookie);
  assert.equal(response.status, 200);
  assert.match(response.text, /Chưa gán nhóm quyền/);
});

test("Đơn hủy được xác nhận trả tiền thủ công vẫn phải đánh dấu đối soát", async () => {
  const order = await booking.create(payload({
    paymentMethod: "bank"
  }));
  const body = {
    fullName: order.fullName,
    phone: order.phone,
    note: "",
    paymentMethod: "bank",
    paymentStatus: "paid",
    status: "cancel"
  };
  const response = await request(app)
    .patch(`/admin/order/edit/${order.id}`)
    .set("Cookie", cookie)
    .send(body);
  assert.equal(response.body.code, "success");
  const saved = await Order.findById(order.id);
  assert.equal(saved.paymentReview, true);
  assert.equal(saved.stockReleased, true);
  assert.ok(saved.paidAt);
  assert.equal((await Tour.findById(tour.id))
    .stockAdult, 2);
});

test("Menu có lối vào trực tiếp liên hệ, tài khoản và phân quyền; dữ liệu cũ còn nguyên",
  async () => {
    const Contact = require("../models/contact.model");
    await Contact.create({
      email: "lien-he-cu@example.com"
    });
    const dashboard = await request(app)
      .get("/admin/dashboard")
      .set("Cookie", cookie);
    for(const [path, label] of [
        ["contact/list", "Thông tin liên hệ"],
        ["setting/account-admin/list", "Tài khoản quản trị"],
        ["setting/role/list", "Phân quyền"]
      ]) {
      assert.ok(dashboard.text.includes(`href="/admin/${path}"`));
      assert.ok(dashboard.text.includes(`<span>${label}</span>`));
      const page = await request(app)
        .get(`/admin/${path}`)
        .set("Cookie", cookie);
      assert.equal(page.status, 200, path);
      assert.equal((page.text.match(/aria-current="page"/g) || [])
        .length, 1, path);
      assert.ok(page.text.includes(`aria-current="page" href="/admin/${path}"`), path);
    }
    const contact = await request(app)
      .get("/admin/contact/list")
      .set("Cookie", cookie);
    assert.match(contact.text, /lien-he-cu@example.com/);
    const role = await Role.findById(account.role);
    const permissionForm = await request(app)
      .get(`/admin/setting/role/edit/${role.id}`)
      .set("Cookie", cookie);
    assert.equal(permissionForm.status, 200);
    assert.equal((permissionForm.text.match(/aria-current="page"/g) || [])
      .length, 1);
    assert.ok(permissionForm.text.includes(
      'aria-current="page" href="/admin/setting/role/list"'));
    assert.match(permissionForm.text, /setting-manage/);
    assert.deepEqual((await Role.findById(role.id))
      .permissions, role.permissions);
  });
test("Không có quyền liên hệ/cài đặt vẫn bị chặn khi mở đường dẫn trực tiếp", async () => {
  await Role.updateOne({
    _id: account.role
  }, {
    permissions: ["tour-view"]
  });
  const page = await request(app)
    .get("/admin/tour/list")
    .set("Cookie", cookie);
  for(const path of ["contact/list", "setting/account-admin/list", "setting/role/list"]) {
    assert.doesNotMatch(page.text, new RegExp(`href="/admin/${path}"`));
    const blocked = await request(app)
      .get(`/admin/${path}`)
      .set("Cookie", cookie);
    assert.equal(blocked.status, 403, path);
  }
});

test("Tour active chưa có lịch hoặc hết chỗ vẫn hiển thị, không cho đặt", async () => {
  await Tour.updateOne({
    _id: tour.id
  }, {
    departureDate: null,
    stockAdult: 0,
    stockChildren: 0,
    stockBaby: 0
  });
  for(const path of ["/", `/category/${root.slug}`, "/search", `/tour/detail/${tour.slug}`]) {
    const response = await request(app)
      .get(path);
    assert.equal(response.status, 200, path);
    assert.match(response.text, /Khám phá Hà Giang/, path);
  }
  const detail = await request(app)
    .get(`/tour/detail/${tour.slug}`);
  assert.doesNotMatch(detail.text, /class="inner-button-add-cart"/);
  await assert.rejects(booking.create(payload()));
});
test("Tour cũ chưa gán danh mục vẫn xuất hiện ở danh sách tổng hợp", async () => {
  await Tour.updateOne({
    _id: tour.id
  }, {
    category: ""
  });
  const response = await request(app)
    .get("/");
  assert.match(response.text, /Khám phá Hà Giang/);
  await assert.rejects(booking.create(payload()));
});

test("Quản lý logo tải ảnh, giữ cấu hình khác, hiển thị trang chủ và gỡ ảnh", async () => {
  const Setting = require("../models/setting-website-info.model");
  await Setting.create({ websiteName: "Tên website thử", phone: "0901234567", bankName: "Ngân hàng thử" });

    const form = await request(app).get("/admin/setting/branding").set("Cookie", cookie);
    assert.equal(form.status, 200);
    assert.match(form.text, /Logo trang chủ/);
    const uploaded = await request(app).patch("/admin/setting/branding").set("Cookie", cookie)
      .attach("logo", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64"), { filename: "logo.png", contentType: "image/png" });
    assert.equal(uploaded.body.code, "success");
    let saved = await Setting.findOne();
    assert.match(saved.logo, /^\/api\/v1\/branding\/logo\/[a-f0-9]{24}$/);
    assert.equal(saved.phone, "0901234567");
    assert.equal(saved.bankName, "Ngân hàng thử");
    const home = await request(app).get("/");
    assert.ok(home.text.includes(saved.logo));
    const removed = await request(app).patch("/admin/setting/branding").set("Cookie", cookie)
      .field("clearLogo", "true");
    assert.equal(removed.body.code, "success");
    saved = await Setting.findOne();
    assert.equal(saved.logo, "");
    const fallback = await request(app).get("/");
    assert.match(fallback.text, /class="site-logo-name">Tên website thử/);
    assert.doesNotMatch(fallback.text, /class="site-logo-image"/);
    await Role.updateOne({ _id: account.role }, { permissions: ["tour-view"] });
    const denied = await request(app).patch("/admin/setting/branding").set("Cookie", cookie).field("clearLogo", "true");
    assert.equal(denied.status, 403);
});
