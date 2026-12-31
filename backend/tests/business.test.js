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
const binaryParser = (res, callback) => {
  const chunks = [];
  res.on("data", chunk => chunks.push(chunk));
  res.on("end", () => callback(null, Buffer.concat(chunks)));
};
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const testCredential = crypto.randomBytes(32).toString("hex");
process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.VNPAY_SECRET = crypto.randomBytes(32).toString("hex");
process.env.VNPAY_TMNCODE = "TEST";
process.env.ZALOPAY_KEY2 = crypto.randomBytes(32).toString("hex");
process.env.ZALOPAY_APPID = "1234";
const app = require("../src/app").createApp();
const Tour = require("../models/tour.model");
const Category = require("../models/category.model");
const City = require("../models/city.model");
const Order = require("../models/order.model");
const Payment = require("../models/payment.model");
const Account = require("../models/account-admin.model");
const CustomerAccount = require("../models/customer-account.model");
const Complaint = require("../models/complaint.model");
const Role = require("../models/role.model");
const ForgotPassword = require("../models/forgot-password.model");
const Coupon = require("../models/coupon.model");
const booking = require("../helpers/booking.helper");
const payment = require("../helpers/payment.helper");
const categories = require("../helpers/category.helper");
const {
  permissionList
} = require("../config/variable.config");
let mongo, dbPath, city, root, child, leaf, tour, account, cookie;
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
const customerToken = customer =>
  `customer_token=${jwt.sign({ id: customer.id, version: customer.tokenVersion || 0, purpose: "customer" }, process.env.JWT_SECRET)}`;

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
  const role = await Role.create({
    name: "Quản trị",
    permissions: permissionList.map((item) => item.value),
  });
  account = await Account.create({
    fullName: "Nguyễn Hải Phong",
    email: "admin@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: role.id,
  });
  cookie = token(account);
});

const Customer = require("../models/customer-account.model");
const Voucher = require("../models/customer-voucher.model");
const Partner = require("../models/partner.model");
const PartnerService = require("../models/partner-service.model");
const PartnerContract = require("../models/partner-contract.model");
const Expense = require("../models/tour-expense.model");
const Payable = require("../models/partner-payable.model");
const Departure = require("../models/departure.model");
const mail = require("../helpers/mail.helper");
const admin = (method, path) => request(app)[method]("/api/v1/admin/business/" + path).set("Cookie", cookie);
let sentCode;
const originalSend = mail.sendMail;
const originalUser = process.env.GMAIL_USER;
const originalPass = process.env.GMAIL_PASS;
before(() => {
  process.env.GMAIL_USER = "test@example.com";
  process.env.GMAIL_PASS = "test";
  mail.sendMail = async (email, subject, content) => { sentCode = content.match(/<strong>(\d{6})<\/strong>/)[1]; };
});
after(() => {
  mail.sendMail = originalSend;
  if(originalUser === undefined) delete process.env.GMAIL_USER; else process.env.GMAIL_USER = originalUser;
  if(originalPass === undefined) delete process.env.GMAIL_PASS; else process.env.GMAIL_PASS = originalPass;
});
const login = async email => {
  const purpose = await CustomerAccount.exists({ email }) ? "signin" : "signup";
  await request(app).post("/api/v1/customer/code").send({ email, purpose, fullName: "Khách kiểm thử" }).expect(200);
  const result = await request(app).post("/api/v1/customer/verify").send({ email, code: sentCode, purpose }).expect(200);
  return result.headers["set-cookie"][0].split(";")[0];
};

test("Tài khoản chỉ xem đơn của email đã xác minh và mã chỉ dùng một lần", async () => {
  await request(app).get("/api/v1/customer/me").expect(401);
  await request(app).post("/api/v1/customer/code").send({ email: "bad" }).expect(400);
  const customerCookie = await login("guest@example.com");
  await request(app).post("/api/v1/customer/verify").send({ email: "guest@example.com", code: sentCode }).expect(400);
  await request(app).patch("/api/v1/customer/profile").set("Cookie", customerCookie)
    .send({ fullName: "Nguyễn An", phone: "0901234567" }).expect(200);
  await request(app).post("/api/v1/order/create").set("Cookie", customerCookie).send(payload()).expect(200);
  const account = (await request(app).get("/api/v1/customer/me").set("Cookie", customerCookie).expect(200)).body.data;
  assert.equal(account.orders.length, 1);
  assert.equal(account.profile.fullName, "Nguyễn An");
  const other = await login("other@example.com");
  assert.equal((await request(app).get("/api/v1/customer/me").set("Cookie", other)).body.data.orders.length, 0);
});
test("Đăng ký và đăng nhập dùng OTP đúng mục đích, từ chối email trùng", async () => {
  const email = "signup-purpose@example.com";
  await request(app).post("/api/v1/customer/code").send({ email, purpose: "signin" }).expect(404);
  await request(app).post("/api/v1/customer/code").send({ email, purpose: "signup", fullName: "Khách đăng ký", phone: "0901234567" }).expect(200);
  const code = sentCode;
  await request(app).post("/api/v1/customer/verify").send({ email, code, purpose: "signin" }).expect(400);
  const registered = await request(app).post("/api/v1/customer/verify").send({ email, code, purpose: "signup" }).expect(200);
  assert.equal(registered.body.data.fullName, "Khách đăng ký");
  await request(app).post("/api/v1/customer/code").send({ email, purpose: "signup", fullName: "Trùng" }).expect(409);
  await request(app).post("/api/v1/customer/code").send({ email, purpose: "signin" }).expect(200);
  const signedIn = await request(app).post("/api/v1/customer/verify").send({ email, code: sentCode, purpose: "signin" }).expect(200);
  assert.equal(signedIn.body.data.email, email);
});

test("Danh sách chờ chỉ nhận lịch thiếu chỗ, tách quyền khách và quản trị", async () => {
  const Waitlist = require("../models/tour-waitlist.model");
  await Tour.updateOne({ _id: tour.id }, {
    $set: { stockAdult: 0, stockChildren: 0, stockBaby: 0 }
  });
  const customer = await CustomerAccount.create({
    email: "waitlist-customer@example.com",
    fullName: "Khách chờ chỗ",
    phone: "0905555444"
  });
  const customerCookie = customerToken(customer);
  const body = { tourId: tour.id, partySize: 3 };
  await request(app).post("/api/v1/customer/waitlist").send(body).expect(401);
  const created = await request(app).post("/api/v1/customer/waitlist")
    .set("Cookie", customerCookie).send(body).expect(201);
  const item = created.body.data;
  assert.equal(item.tourName, tour.name);
  assert.equal(item.partySize, 3);
  assert.equal(item.status, "waiting");
  await request(app).post("/api/v1/customer/waitlist")
    .set("Cookie", customerCookie).send(body).expect(409);

  const otherCustomer = await CustomerAccount.create({
    email: "waitlist-other@example.com",
    fullName: "Khách khác"
  });
  const otherList = (await request(app).get("/api/v1/customer/waitlist")
    .set("Cookie", customerToken(otherCustomer)).expect(200)).body.data;
  assert.equal(otherList.total, 0);
  await request(app).patch("/api/v1/customer/waitlist/" + item.id + "/cancel")
    .set("Cookie", customerToken(otherCustomer)).send({ version: 0 }).expect(409);
  assert.equal((await request(app).get("/api/v1/customer/waitlist")
    .set("Cookie", customerCookie).expect(200)).body.data.items[0].id, item.id);

  const adminPath = "/api/v1/admin/business/waitlist";
  await request(app).get(adminPath).expect(401);
  const noBusiness = await Role.create({ name: "Waitlist viewer", permissions: [] });
  const viewer = await Account.create({
    fullName: "Người xem",
    email: "waitlist-viewer@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: noBusiness.id
  });
  await request(app).get(adminPath).set("Cookie", token(viewer)).expect(403);
  const adminList = (await request(app).get(adminPath).set("Cookie", cookie).expect(200)).body.data;
  assert.equal(adminList.counts.waiting, 1);
  assert.equal(adminList.items[0].customerName, customer.fullName);
  await request(app).patch(adminPath + "/" + item.id)
    .set("Cookie", cookie).send({ status: "contacted", version: 0 }).expect(200);
  const CustomerNotice = require("../models/customer-notice.model");
  assert.equal(await CustomerNotice.countDocuments({ key: item.id + ":waitlist:contacted" }), 1);
  await request(app).patch(adminPath + "/" + item.id)
    .set("Cookie", cookie).send({ status: "booked", version: 0 }).expect(409);
  await request(app).patch(adminPath + "/" + item.id)
    .set("Cookie", cookie).send({ status: "waiting", version: 1 }).expect(200);
  const account = (await request(app).get("/api/v1/customer/me")
    .set("Cookie", customerCookie).expect(200)).body.data;
  assert.equal(account.waitlists[0].status, "waiting");
  await request(app).patch("/api/v1/customer/waitlist/" + item.id + "/cancel")
    .set("Cookie", customerCookie).send({ version: 2 }).expect(200);
  assert.equal((await Waitlist.findById(item.id)).status, "cancelled");
});

test("Dữ liệu mẫu trong danh sách chờ không gửi thông báo cho khách thật", async () => {
  const Waitlist = require("../models/tour-waitlist.model");
  const CustomerNotice = require("../models/customer-notice.model");
  const item = await Waitlist.create({
    customerId: "demo-customer-id",
    tourId: tour.id,
    tourNameSnapshot: "Tour mẫu kiểm tra",
    customerNameSnapshot: "Khách mẫu",
    customerEmailSnapshot: "demo-waitlist@example.com",
    partySize: 2,
    status: "waiting",
    isDemo: true
  });
  await request(app).patch("/api/v1/admin/business/waitlist/" + item.id)
    .set("Cookie", cookie).send({ status: "contacted", version: 0 }).expect(200);
  assert.equal(await CustomerNotice.countDocuments({ key: item.id + ":waitlist:contacted" }), 0);
});

test("Danh sách chờ lịch riêng chỉ cho phép yêu cầu vượt số ghế còn lại", async () => {
  const Departure = require("../models/departure.model");
  const customer = await CustomerAccount.create({
    email: "waitlist-departure@example.com",
    fullName: "Khách lịch riêng"
  });
  const customerCookie = customerToken(customer);
  await Tour.updateOne({ _id: tour.id }, { $set: { managedDepartures: true } });
  const departure = await Departure.create({
    tourId: tour.id,
    departureDate: new Date(Date.now() + 20 * 86400000),
    priceNewAdult: 1000000,
    priceNewChildren: 500000,
    priceNewBaby: 0,
    stockAdult: 1,
    stockChildren: 0,
    stockBaby: 0,
    status: "active"
  });
  await request(app).post("/api/v1/customer/waitlist")
    .set("Cookie", customerCookie)
    .send({ tourId: tour.id, departureId: departure.id, partySize: 1 })
    .expect(409);
  await request(app).post("/api/v1/customer/waitlist")
    .set("Cookie", customerCookie)
    .send({ tourId: tour.id, departureId: departure.id, partySize: 2 })
    .expect(201);
});

test("Hủy đơn tự giữ chỗ theo FIFO và khách xác nhận đơn không trừ tồn lần hai", async () => {
  const Waitlist = require("../models/tour-waitlist.model");
  const CustomerNotice = require("../models/customer-notice.model");
  await Tour.updateOne({ _id: tour.id }, { $set: { stockAdult: 0, stockChildren: 0, stockBaby: 0 } });
  const first = await CustomerAccount.create({ email: "waitlist-first@example.com", fullName: "Khách chờ trước", phone: "0905555101" });
  const second = await CustomerAccount.create({ email: "waitlist-second@example.com", fullName: "Khách chờ sau", phone: "0905555102" });
  const firstResponse = await request(app).post("/api/v1/customer/waitlist")
    .set("Cookie", customerToken(first)).send({ tourId: tour.id, partySize: 1 }).expect(201);
  const secondResponse = await request(app).post("/api/v1/customer/waitlist")
    .set("Cookie", customerToken(second)).send({ tourId: tour.id, partySize: 1 }).expect(201);
  const firstWaitlist = firstResponse.body.data;
  const secondWaitlist = secondResponse.body.data;
  await request(app).post("/api/v1/customer/waitlist")
    .set("Cookie", customerToken(first)).send({ tourId: tour.id, partySize: 1 }).expect(409);

  const cancellation = await Order.create({
    code: "WAITLIST-RELEASE-1",
    fullName: "Đơn vừa hủy",
    phone: "0905555199",
    items: [{ tourId: tour.id, locationFrom: city.id, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }],
    status: "cancel",
    stockReleased: false,
    paymentMethod: "money"
  });
  await mongoose.connection.transaction(async session => {
    await booking.release(cancellation, session);
    await cancellation.save({ session });
  });
  const offered = await Waitlist.findById(firstWaitlist.id);
  assert.equal(offered.status, "offered");
  assert.equal(offered.offerUnitPrice, tour.priceNewAdult);
  assert.ok(offered.offerExpiresAt > new Date());
  assert.equal((await Waitlist.findById(secondWaitlist.id)).status, "waiting");
  assert.equal((await Tour.findById(tour.id)).stockAdult, 0);
  assert.equal(await CustomerNotice.countDocuments({ key: firstWaitlist.id + ":waitlist:offered:1" }), 1);

  const confirmed = await request(app).post("/api/v1/customer/waitlist/" + firstWaitlist.id + "/confirm")
    .set("Cookie", customerToken(first)).send({ version: offered.version }).expect(200);
  const order = await Order.findById(confirmed.body.data.order.id);
  assert.equal(order.source, "waitlist");
  assert.equal(order.customerId, first.id);
  assert.equal(order.total, tour.priceNewAdult);
  assert.equal(await Order.countDocuments({ bookingRequestKey: "waitlist:" + firstWaitlist.id }), 1);
  assert.equal((await Waitlist.findById(firstWaitlist.id)).status, "booked");
  assert.equal((await Tour.findById(tour.id)).stockAdult, 0);
  const replay = await request(app).post("/api/v1/customer/waitlist/" + firstWaitlist.id + "/confirm")
    .set("Cookie", customerToken(first)).send({ version: offered.version }).expect(200);
  assert.equal(replay.body.data.idempotent, true);
  assert.equal(await Order.countDocuments({ bookingRequestKey: "waitlist:" + firstWaitlist.id }), 1);
});

test("Hết hạn giữ chỗ tự giải phóng tồn và chuyển lượt tiếp theo", async () => {
  const Waitlist = require("../models/tour-waitlist.model");
  await Tour.updateOne({ _id: tour.id }, { $set: { stockAdult: 0, stockChildren: 0, stockBaby: 0 } });
  const customers = await CustomerAccount.create([
    { email: "waitlist-expire-first@example.com", fullName: "Khách hết hạn trước", phone: "0905555201" },
    { email: "waitlist-expire-second@example.com", fullName: "Khách nhận lượt tiếp", phone: "0905555202" }
  ]);
  const created = [];
  for(const customer of customers) {
    created.push((await request(app).post("/api/v1/customer/waitlist")
      .set("Cookie", customerToken(customer)).send({ tourId: tour.id, partySize: 1 }).expect(201)).body.data);
  }
  const cancellation = await Order.create({
    code: "WAITLIST-RELEASE-2", fullName: "Đơn hoàn chỗ", phone: "0905555299",
    items: [{ tourId: tour.id, locationFrom: city.id, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }],
    status: "cancel", stockReleased: false, paymentMethod: "money"
  });
  await mongoose.connection.transaction(async session => {
    await booking.release(cancellation, session);
    await cancellation.save({ session });
  });
  await Waitlist.updateOne({ _id: created[0].id }, { $set: { offerExpiresAt: new Date(Date.now() - 1000) } });
  await require("../helpers/waitlist.helper").processExpiredOffers();
  assert.equal((await Waitlist.findById(created[0].id)).status, "expired");
  assert.equal((await Waitlist.findById(created[1].id)).status, "offered");
  assert.equal((await Tour.findById(tour.id)).stockAdult, 0);
});

test("Danh sách chờ không bỏ qua khách đầu khi số chỗ vừa trống chưa đủ cho nhóm", async () => {
  const Waitlist = require("../models/tour-waitlist.model");
  const first = await CustomerAccount.create({ email: "waitlist-fifo-large@example.com", fullName: "Khách đăng ký trước" });
  const second = await CustomerAccount.create({ email: "waitlist-fifo-small@example.com", fullName: "Khách đăng ký sau" });
  await Tour.updateOne({ _id: tour.id }, { $set: { stockAdult: 1 } });
  const base = {
    tourId: tour.id,
    locationFrom: city.id,
    tourNameSnapshot: tour.name,
    departureDateSnapshot: tour.departureDate,
    customerNameSnapshot: "Khách chờ",
    customerEmailSnapshot: "waitlist-fifo@example.com",
    status: "waiting"
  };
  const firstItem = await Waitlist.create({
    ...base,
    customerId: first.id,
    customerNameSnapshot: first.fullName,
    customerEmailSnapshot: first.email,
    activeKey: first.id + ":" + tour.id + ":",
    partySize: 2,
    createdAt: new Date(Date.now() - 1000)
  });
  const secondItem = await Waitlist.create({
    ...base,
    customerId: second.id,
    customerNameSnapshot: second.fullName,
    customerEmailSnapshot: second.email,
    activeKey: second.id + ":" + tour.id + ":",
    partySize: 1
  });
  await mongoose.connection.transaction(session => require("../helpers/waitlist.helper").promoteForItem({
    tourId: tour.id, departureId: "", locationFrom: city.id, quantityAdult: 1
  }, session));
  assert.equal((await Waitlist.findById(firstItem.id)).status, "waiting");
  assert.equal((await Waitlist.findById(secondItem.id)).status, "waiting");
  assert.equal((await Tour.findById(tour.id)).stockAdult, 1);
});

test("Đánh giá hướng dẫn viên cần đơn hoàn thành và đúng phân công; có phản hồi quản trị", async () => {
  const customer = await CustomerAccount.create({
    email: "guide-feedback-customer@example.com",
    fullName: "Khách đánh giá"
  });
  const customerCookie = customerToken(customer);
  await request(app).post("/api/v1/order/create")
    .set("Cookie", customerCookie).send(payload()).expect(200);
  const order = await Order.findOne({ customerId: customer.id });
  assert.equal((await request(app).get("/api/v1/customer/guide-reviews")
    .set("Cookie", customerCookie).expect(200)).body.data.items.length, 0);
  const departureDate = new Date(Date.now() - 2 * 86400000);
  await Order.updateOne({ _id: order.id }, {
    $set: {
      status: "done",
      paymentStatus: "paid",
      paidAmount: 1000000,
      "items.0.departureDate": departureDate
    }
  });
  const guide = await Partner.create({ type: "guide", name: "Hướng dẫn viên mẫu", status: "active" });
  const Assignment = require("../models/partner-assignment.model");
  await Assignment.create({
    tourId: tour.id,
    departureId: "",
    partnerId: guide.id,
    service: "Hướng dẫn tour",
    serviceDate: departureDate,
    status: "pending",
    deleted: false
  });
  assert.equal((await request(app).get("/api/v1/customer/guide-reviews")
    .set("Cookie", customerCookie).expect(200)).body.data.items.length, 0);
  await Assignment.updateOne({ partnerId: guide.id }, { $set: { status: "confirmed" } });
  const input = {
    orderId: order.id,
    guidePartnerId: guide.id,
    rating: 5,
    punctuality: 5,
    communication: 4,
    professionalism: 5,
    safety: 5,
    content: "Hướng dẫn tận tình, lịch trình rõ ràng và đúng giờ."
  };
  const eligible = (await request(app).get("/api/v1/customer/guide-reviews")
    .set("Cookie", customerCookie).expect(200)).body.data.items;
  assert.equal(eligible.length, 1);
  assert.equal(eligible[0].guideName, guide.name);
  const created = await request(app).post("/api/v1/customer/guide-reviews")
    .set("Cookie", customerCookie).send(input).expect(201);
  assert.equal(created.body.data.feedback.rating, 5);
  await request(app).post("/api/v1/customer/guide-reviews")
    .set("Cookie", customerCookie).send(input).expect(409);

  const otherCustomer = await CustomerAccount.create({ email: "other-guide-feedback@example.com" });
  await request(app).post("/api/v1/customer/guide-reviews")
    .set("Cookie", customerToken(otherCustomer)).send(input).expect(403);
  const adminPath = "/api/v1/admin/guide-feedback";
  await request(app).get(adminPath).expect(401);
  const noBusiness = await Role.create({ name: "Guide feedback viewer", permissions: [] });
  const viewer = await Account.create({
    fullName: "Người xem phản hồi",
    email: "guide-feedback-viewer@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: noBusiness.id
  });
  await request(app).get(adminPath).set("Cookie", token(viewer)).expect(403);
  const list = (await request(app).get(adminPath).set("Cookie", cookie).expect(200)).body.data;
  assert.equal(list.summary.total, 1);
  assert.equal(list.items[0].guideName, guide.name);
  assert.equal(list.guidePerformance[0].guidePartnerId, guide.id);
  assert.equal(list.guidePerformance[0].trips, 1);
  assert.equal(list.guidePerformance[0].passengersServed, 1);
  assert.equal(list.guidePerformance[0].feedbackCount, 1);
  assert.equal(list.guidePerformance[0].averageRating, 5);
  assert.equal(list.guidePerformance[0].completionRate, 0);
  await request(app).patch(adminPath + "/" + created.body.data.feedback.id)
    .set("Cookie", cookie)
    .send({ status: "under_review", adminResponse: "Cảm ơn bạn đã góp ý.", version: 0 })
    .expect(200);
  const CustomerNotice = require("../models/customer-notice.model");
  assert.equal(await CustomerNotice.countDocuments({
    key: created.body.data.feedback.id + ":guide-feedback:response:1"
  }), 1);
  await request(app).patch(adminPath + "/" + created.body.data.feedback.id)
    .set("Cookie", cookie)
    .send({ status: "published", adminResponse: "", version: 0 })
    .expect(409);
  const refreshed = (await request(app).get("/api/v1/customer/guide-reviews")
    .set("Cookie", customerCookie).expect(200)).body.data.items[0];
  assert.equal(refreshed.feedback.status, "under_review");
  assert.equal(refreshed.feedback.adminResponse, "Cảm ơn bạn đã góp ý.");
  await request(app).patch(adminPath + "/" + created.body.data.feedback.id)
    .set("Cookie", cookie)
    .send({ status: "published", adminResponse: "Cảm ơn bạn đã góp ý.", version: 1 })
    .expect(200);
  await Assignment.updateOne({ partnerId: guide.id }, { $set: { status: "completed" } });
  const availableAfterCompletion = (await request(app).get("/api/v1/customer/guide-reviews")
    .set("Cookie", customerCookie).expect(200)).body.data.items;
  assert.equal(availableAfterCompletion.length, 1);
  const completedGuideReport = (await request(app).get(adminPath).set("Cookie", cookie).expect(200)).body.data.guidePerformance[0];
  assert.equal(completedGuideReport.trips, 1);
  assert.equal(completedGuideReport.passengersServed, 1);
  assert.equal(completedGuideReport.feedbackCount, 1);
  assert.equal(completedGuideReport.averageRating, 5);
  assert.equal(completedGuideReport.completionRate, 100);
});

test("Hướng dẫn viên chỉ nhận tổng hợp và nhận xét đã công khai thuộc phân công của mình", async () => {
  const GuideFeedback = require("../models/guide-feedback.model");
  const guideRole = await Role.create({ name: "Hướng dẫn viên", permissions: ["guide-serve"] });
  const guideAccount = await Account.create({
    fullName: "Hướng dẫn viên đăng nhập",
    email: "guide-feedback-own@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: guideRole.id
  });
  const guide = await Partner.create({
    accountId: guideAccount.id,
    type: "guide",
    name: "Hướng dẫn viên của tôi",
    status: "active"
  });
  await GuideFeedback.create({
    customerId: "demo-feedback-customer",
    customerNameSnapshot: "Khách mẫu",
    orderId: new mongoose.Types.ObjectId(),
    guidePartnerId: guide.id,
    guideNameSnapshot: guide.name,
    tourId: tour.id,
    tourNameSnapshot: tour.name,
    rating: 4,
    punctuality: 4,
    communication: 5,
    professionalism: 4,
    safety: 5,
    content: "Khách hài lòng với cách hướng dẫn.",
    status: "published"
  });
  await GuideFeedback.create({
    customerId: "demo-feedback-customer-2",
    customerNameSnapshot: "Khách mẫu 2",
    orderId: new mongoose.Types.ObjectId(),
    guidePartnerId: guide.id,
    guideNameSnapshot: guide.name,
    tourId: tour.id,
    tourNameSnapshot: tour.name,
    rating: 1,
    punctuality: 1,
    communication: 1,
    professionalism: 1,
    safety: 1,
    content: "Phản hồi mẫu không được hiển thị cho hướng dẫn viên.",
    status: "published",
    isDemo: true
  });
  const response = (await request(app).get("/api/v1/admin/guide/list")
    .set("Cookie", token(guideAccount)).expect(200)).body.data;
  assert.equal(response.feedbackSummary.total, 1);
  assert.equal(response.recentFeedback.length, 1);
  assert.equal(response.recentFeedback[0].rating, 4);
});

test("Điểm và voucher cá nhân chỉ dùng một lần bởi chủ sở hữu", async () => {
  const ownerCustomer = await Customer.create({ email: "owner@example.com", fullName: "Khách kiểm thử" });
  const owner = customerToken(ownerCustomer);
  await request(app).post("/api/v1/order/create").set("Cookie", owner).send(payload()).expect(200);
  await Order.updateOne({}, { paymentStatus: "paid", paidAmount: 1000000, status: "done" });
  const me = (await request(app).get("/api/v1/customer/me").set("Cookie", owner)).body.data;
  assert.equal(me.balance.available, 100);
  const voucher = (await request(app).post("/api/v1/customer/voucher").set("Cookie", owner).expect(200)).body.data;
  const body = payload({ couponCode: voucher.code });
  await request(app).post("/api/v1/order/create").send(body).expect(401);
  await request(app).post("/api/v1/order/create").set("Cookie", owner).send(body).expect(200);
  await request(app).post("/api/v1/order/create").set("Cookie", owner).send(body).expect(400);
  const reservedVoucher = await Voucher.findById(voucher.id);
  assert.ok(reservedVoucher.reservedOrderId);
  assert.equal(reservedVoucher.usedOrderId, "");
  await request(app).post("/api/v1/customer/voucher").set("Cookie", owner).expect(400);
});
test("Đối tác, phân công và chi phí được kiểm tra theo tour", async () => {
  await request(app).get("/api/v1/admin/business/list").expect(401);
  const partner = (await admin("post", "partners").send({ type: "hotel", name: "Khách sạn Hà Nội", status: "active" }).expect(200)).body.data;
  assert.ok(await Partner.findById(partner.id));
  const assignment = { tourId: tour.id, partnerId: partner.id, departureId: "", service: "Phòng nghỉ", serviceDate: "2027-01-15", status: "confirmed", notes: "" };
  await admin("post", "assignments").send(assignment).expect(200);
  await admin("post", "assignments").send({ ...assignment, partnerId: "000000000000000000000000" }).expect(400);
  const expense = { tourId: tour.id, partnerId: partner.id, departureId: "", title: "Khách sạn", planned: 300000, actual: 250000, incurredAt: "2027-01-15", notes: "" };
  await admin("post", "expenses").send(expense).expect(200);
  await admin("post", "expenses").send({ ...expense, actual: -1 }).expect(400);
  assert.equal(await Expense.countDocuments(), 1);
});
test("Bảng giá và hợp đồng nhà cung cấp kiểm tra quyền, hạn và trùng mã", async () => {
  await admin("get", "list").expect(200);
  const partner = (await admin("post", "partners").send({
    type: "hotel", name: "Khách sạn mẫu", status: "active"
  }).expect(200)).body.data;
  const serviceBody = {
    partnerId: partner.id,
    code: "KS-DN-DBL-2027",
    name: "Phòng đôi ngày thường",
    category: "hotel",
    unit: "room-night",
    unitPrice: 1250000,
    capacity: 24,
    validFrom: "2027-01-01",
    validUntil: "2027-05-31",
    cancellationPolicy: "Hủy trước 7 ngày, hoàn 80%.",
    notes: "Giá chưa gồm phụ thu lễ.",
    status: "active"
  };
  const createdService = (await admin("post", "partner-services").send(serviceBody).expect(200)).body.data;
  assert.equal(createdService.unitPrice, 1250000);
  await admin("post", "partner-services").send(serviceBody).expect(409);
  await admin("post", "partner-services").send({
    ...serviceBody, code: "KS-DN-INVALID", validFrom: "2027-06-01", validUntil: "2027-05-31"
  }).expect(400);
  await admin("post", "partner-services").send({ ...serviceBody, code: "KS-DN-VE", category: "vehicle" }).expect(400);

  const contractBody = {
    partnerId: partner.id,
    contractNo: "HD-KS-2027-001",
    title: "Hợp đồng lưu trú tour Đà Nẵng",
    signedAt: "2026-12-20",
    validFrom: "2027-01-01",
    validUntil: "2027-12-31",
    paymentTerms: "Đặt cọc 30%, thanh toán phần còn lại sau nghiệm thu.",
    cancellationTerms: "Báo hủy trước 7 ngày.",
    notes: "Lưu ý giờ nhận phòng.",
    status: "active"
  };
  const createdContract = (await admin("post", "partner-contracts").send(contractBody).expect(200)).body.data;
  await admin("post", "partner-contracts").send(contractBody).expect(409);
  await admin("post", "partner-contracts").send({ ...contractBody, contractNo: "HD-KS-2027-002", signedAt: "" }).expect(400);
  await admin("patch", "partner-services/" + createdService.id).send({ ...serviceBody, status: "inactive" }).expect(200);
  await admin("delete", "partner-services/" + createdService.id).expect(200);
  await admin("delete", "partner-contracts/" + createdContract.id).expect(200);
  assert.equal(await PartnerService.countDocuments({ deleted: false }), 0);
  assert.equal(await PartnerContract.countDocuments({ deleted: false }), 0);
});
test("Dự toán lấy giá nhà cung cấp theo lịch và giữ snapshot khi giá đổi", async () => {
  const partner = (await admin("post", "partners").send({
    type: "hotel", name: "Khách sạn giá vốn", status: "active"
  }).expect(200)).body.data;
  const service = (await admin("post", "partner-services").send({
    partnerId: partner.id,
    code: "KS-GIAVON-2027",
    name: "Phòng đôi",
    category: "hotel",
    unit: "room-night",
    unitPrice: 1250000,
    capacity: 20,
    validFrom: "2027-01-01",
    validUntil: "2027-05-31",
    cancellationPolicy: "",
    notes: "",
    status: "active"
  }).expect(200)).body.data;
  const departure = await Departure.create({
    tourId: tour.id,
    departureDate: new Date("2027-04-10T00:00:00.000Z"),
    priceNewAdult: 1000000,
    priceNewChildren: 500000,
    priceNewBaby: 0,
    stockAdult: 10,
    stockChildren: 5,
    stockBaby: 2
  });
  const lateDeparture = await Departure.create({
    tourId: tour.id,
    departureDate: new Date("2027-06-01T00:00:00.000Z"),
    priceNewAdult: 1000000,
    priceNewChildren: 500000,
    priceNewBaby: 0,
    stockAdult: 10,
    stockChildren: 5,
    stockBaby: 2
  });
  const body = {
    tourId: tour.id,
    departureId: departure.id,
    partnerId: partner.id,
    sourceServiceId: service.id,
    sourceServiceSnapshot: { code: "FAKE", unitPrice: 1 },
    quantity: 2,
    title: "Dự toán phòng đôi",
    planned: 1,
    actual: 0,
    incurredAt: "2027-04-10",
    notes: ""
  };
  const created = (await admin("post", "expenses").send(body).expect(200)).body.data;
  assert.equal(created.planned, 2500000);
  assert.equal(created.partnerId, partner.id);
  assert.equal(created.sourceServiceSnapshot.code, "KS-GIAVON-2027");
  assert.equal(created.sourceServiceSnapshot.unitPrice, 1250000);
  await admin("post", "expenses").send({ ...body, departureId: "", quantity: 1 }).expect(400);
  await admin("post", "expenses").send({ ...body, quantity: 0 }).expect(400);
  await admin("post", "expenses").send({ ...body, quantity: 21 }).expect(400);
  await admin("post", "expenses").send({ ...body, departureId: lateDeparture.id }).expect(400);

  await PartnerService.updateOne({ _id: service.id }, { $set: { unitPrice: 1500000, status: "inactive" } });
  const updated = (await admin("patch", "expenses/" + created.id).send({
    ...body,
    quantity: 3,
    planned: 0,
    actual: 900000
  }).expect(200)).body.data;
  assert.equal(updated.planned, 3750000);
  assert.equal(updated.actual, 900000);
  assert.equal(updated.sourceServiceSnapshot.unitPrice, 1250000);
});
test("Fixture demo có 12 nhà cung cấp, 24 bảng giá và 8 hợp đồng chỉ trong test", async () => {
  const { buildSupplierDemo } = require("../fixtures/supplier-demo");
  const demo = buildSupplierDemo();
  const partners = await Partner.insertMany(demo.partners);
  await PartnerService.insertMany(demo.services.map(({ partnerIndex, ...item }) => ({
    ...item,
    partnerId: partners[partnerIndex].id
  })));
  await PartnerContract.insertMany(demo.contracts.map(({ partnerIndex, ...item }) => ({
    ...item,
    partnerId: partners[partnerIndex].id,
    createdBy: "test-fixture"
  })));
  assert.equal(await Partner.countDocuments({ isDemo: true }), 12);
  assert.equal(await PartnerService.countDocuments({ isDemo: true }), 24);
  assert.equal(await PartnerContract.countDocuments({ isDemo: true }), 8);
  const response = (await admin("get", "list").expect(200)).body.data;
  assert.equal(response.services.length, 24);
  assert.equal(response.contracts.length, 8);
});
test("Báo cáo tính doanh thu sau giảm và trừ chi phí", async () => {
  const reportCustomer = await login("report-customer@example.com");
  await request(app).post("/api/v1/order/create").set("Cookie", reportCustomer).send(payload()).expect(200);
  await Order.updateOne({}, { paymentStatus: "paid", paidAt: new Date("2027-01-15T05:00:00Z") });
  await admin("post", "expenses").send({ tourId: tour.id, title: "Xe", planned: 300000, actual: 250000, incurredAt: "2027-01-15" }).expect(200);
  const report = (await admin("get", "report?from=2027-01-01&to=2028-01-01").expect(200)).body.data;
  assert.equal(report.totals.revenue, 1000000);
  assert.equal(report.totals.profit, 750000);
  assert.equal(report.months.length, 1);
  await admin("get", "report?from=2028-01-01&to=2027-01-01").expect(400);

  const excel = await admin("get", "report/export?from=2027-01-01&to=2028-01-01")
    .buffer(true)
    .parse(binaryParser)
    .expect(200);
  assert.match(excel.headers["content-type"], /spreadsheetml\.sheet/);
  assert.match(excel.headers["content-disposition"], /bao-cao-doanh-thu-chi-phi-2027-01-01-den-2028-01-01\.xlsx/);
  assert.equal(excel.body.subarray(0, 2).toString(), "PK");
  const workbook = new (require("exceljs").Workbook)();
  await workbook.xlsx.load(excel.body);
  assert.deepEqual(workbook.worksheets.map(sheet => sheet.name), ["Tổng quan", "Theo tháng", "Theo tour"]);
  assert.equal(workbook.getWorksheet("Tổng quan").getCell("B5").value, 1000000);
  assert.equal(workbook.getWorksheet("Theo tháng").getCell("A5").value, "2027-01");
  assert.equal(workbook.getWorksheet("Theo tháng").getCell("C5").value, 1000000);
  assert.equal(workbook.getWorksheet("Theo tháng").getCell("D6").value, 300000);
  assert.equal(workbook.getWorksheet("Theo tháng").getCell("E6").value, 250000);
  assert.equal(workbook.getWorksheet("Theo tháng").getCell("F6").value, 750000);
  assert.equal(workbook.getWorksheet("Theo tour").getCell("E5").value, 750000);
  assert.equal(workbook.getWorksheet("Theo tháng").views[0].ySplit, 4);
  assert.equal(workbook.getWorksheet("Theo tháng").pageSetup.orientation, "landscape");
  await admin("get", "report/export?from=2027-02-30&to=2028-01-01").expect(400);
});

test("Sửa, xóa đối tác và chi phí giữ lịch sử, chặn đối tác đang phân công", async () => {
  const partner = (await admin("post", "partners").send({ type: "guide", name: "Hướng dẫn An", status: "active" })).body.data;
  await admin("patch", "partners/" + partner.id).send({ type: "guide", name: "Hướng dẫn Bình", status: "active" }).expect(200);
  const body = { tourId: tour.id, partnerId: partner.id, departureId: "", service: "Dẫn đoàn", serviceDate: "2027-01-15", status: "pending", notes: "" };
  const assignment = (await admin("post", "assignments").send(body)).body.data;
  await admin("delete", "partners/" + partner.id).expect(409);
  await admin("patch", "assignments/" + assignment.id).send({ ...body, status: "cancelled" }).expect(200);
  await admin("delete", "partners/" + partner.id).expect(200);
  await admin("delete", "partners/" + partner.id).expect(404);
  const expenseBody = { tourId: tour.id, departureId: "", partnerId: "", title: "Xe", planned: 100, actual: 80, incurredAt: "2027-01-15", notes: "" };
  const expense = (await admin("post", "expenses").send(expenseBody)).body.data;
  await admin("patch", "expenses/" + expense.id).send({ ...expenseBody, actual: 90 }).expect(200);
  await admin("delete", "expenses/" + expense.id).expect(200);
});
test("Tài khoản chỉ xem đơn không truy cập tài chính; danh sách trả quyền quản trị", async () => {
  const role = await Role.create({ name: "Chỉ xem", permissions: ["order-view"] });
  const viewer = await Account.create({ fullName: "Người xem", email: "viewer@example.com", password: testCredential, status: "active", role: role.id });
  await request(app).get("/api/v1/admin/business/list").set("Cookie", token(viewer)).expect(403);
  const data = (await admin("get", "list").expect(200)).body.data;
  assert.ok(data.permissions.includes("business-manage"));
});
test("Mã voucher cá nhân không được tạo trong danh sách mã công khai", async () => {
  await request(app).post("/api/v1/admin/coupon/save").set("Cookie", cookie).send({
    code: "LOY-TEST", percent: 5, minTotal: 0, maxDiscount: 0,
    expiresAt: new Date(Date.now() + 86400000), status: "active"
  }).expect(400);
});

test("Mã giảm giá giới hạn lượt, giữ chỗ khi đặt và trả lượt khi đơn hủy", async () => {
  const saved = await request(app).post("/api/v1/admin/coupon/save").set("Cookie", cookie).send({
    code: "LIMITED-ONE",
    percent: 10,
    minTotal: 0,
    maxDiscount: 0,
    usageLimit: 1,
    expiresAt: new Date(Date.now() + 86400000),
    status: "active"
  }).expect(200);
  assert.equal(saved.body.code, "success");
  const coupon = await Coupon.findOne({ code: "LIMITED-ONE" });
  assert.equal(coupon.usageLimit, 1);
  assert.equal(coupon.usedCount, 0);
  assert.equal(coupon.reservedCount, 0);

  await Tour.updateOne({ _id: tour.id }, { $set: { stockAdult: 5 } });
  const first = await booking.create(payload({ couponCode: coupon.code }));
  assert.equal(first.discount, 100000);
  assert.equal(first.publicCouponReservationStatus, "reserved");
  let current = await Coupon.findById(coupon.id);
  assert.equal(current.reservedCount, 1);
  await assert.rejects(
    () => booking.create(payload({ couponCode: coupon.code })),
    /hết lượt/
  );

  const couponHelper = require("../helpers/coupon.helper");
  await mongoose.connection.transaction(async session => {
    const order = await Order.findById(first.id).session(session);
    await couponHelper.release(order, session);
  });
  current = await Coupon.findById(coupon.id);
  assert.equal(current.reservedCount, 0);
  assert.equal((await Order.findById(first.id)).publicCouponReservationStatus, "released");

  const second = await booking.create(payload({ couponCode: coupon.code }));
  const paymentRecord = await Payment.create({
    reference: "LIMITED-COUPON-PAYMENT",
    orderId: second.id,
    provider: "vnpay",
    amount: second.total
  });
  const settled = await payment.settle(
    "vnpay", paymentRecord.reference, second.total, true, "TX-LIMITED-COUPON"
  );
  assert.equal(settled.order.paymentStatus, "paid");
  assert.equal((await Order.findById(second.id)).publicCouponReservationStatus, "used");
  current = await Coupon.findById(coupon.id);
  assert.equal(current.usedCount, 1);
  assert.equal(current.reservedCount, 0);
  await assert.rejects(
    () => booking.create(payload({ couponCode: coupon.code })),
    /hết lượt/
  );
});

test("Hai đơn tranh lượt cuối của mã giảm giá chỉ có một đơn giữ được lượt", async () => {
  await Coupon.create({
    code: "RACE-ONE",
    percent: 5,
    minTotal: 0,
    maxDiscount: 0,
    usageLimit: 1,
    expiresAt: new Date(Date.now() + 86400000),
    status: "active"
  });
  const attempts = await Promise.allSettled([
    booking.create(payload({ couponCode: "RACE-ONE" })),
    booking.create(payload({ couponCode: "RACE-ONE" }))
  ]);
  assert.equal(attempts.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(attempts.filter(result => result.status === "rejected").length, 1);
  const coupon = await Coupon.findOne({ code: "RACE-ONE" });
  assert.equal(coupon.usedCount, 0);
  assert.equal(coupon.reservedCount, 1);
});

test("Mã giảm giá không giới hạn lượt khi admin đặt giới hạn bằng 0", async () => {
  await request(app).post("/api/v1/admin/coupon/save").set("Cookie", cookie).send({
    code: "NO-LIMIT",
    percent: 5,
    minTotal: 0,
    maxDiscount: 0,
    usageLimit: 0,
    expiresAt: new Date(Date.now() + 86400000),
    status: "active"
  }).expect(200);
  const first = await booking.create(payload({ couponCode: "NO-LIMIT" }));
  const second = await booking.create(payload({ couponCode: "NO-LIMIT" }));
  assert.equal(first.publicCouponReservationStatus, "reserved");
  assert.equal(second.publicCouponReservationStatus, "reserved");
  const coupon = await Coupon.findOne({ code: "NO-LIMIT" });
  assert.equal(coupon.usageLimit, 0);
  assert.equal(coupon.reservedCount, 2);
});

test("Lịch sử phân trang chỉ trả đơn của khách đang đăng nhập", async () => {
  const owner = await login("pages@example.com");
  const customer = await Customer.findOne({ email: "pages@example.com" });
  await Order.insertMany(Array.from({ length: 21 }, (_, index) => ({
    code: "PAGE-" + index, customerId: customer.id, fullName: "Khách", phone: "0901234567",
    items: [], total: 100, paymentMethod: "money"
  })));
  await Order.create({ code: "OTHER", customerId: "000000000000000000000000", fullName: "Khác", phone: "0901234568", items: [] });
  const first = (await request(app).get("/api/v1/customer/me").set("Cookie", owner)).body.data;
  assert.equal(first.orders.length, 20);
  assert.equal(first.orderCount, 21);
  const second = (await request(app).get("/api/v1/customer/orders?page=2").set("Cookie", owner).expect(200)).body.data;
  assert.equal(second.orders.length, 1);
  await request(app).get("/api/v1/customer/orders?page=-1").set("Cookie", owner).expect(400);
});


test("Khiếu nại khách giới hạn theo chủ đơn, phân trang và đồng bộ an toàn với CRM", async () => {
  const owner = await CustomerAccount.create({ email: "complaint-owner@example.com", fullName: "Khách khiếu nại", phone: "0901111222" });
  const other = await CustomerAccount.create({ email: "complaint-other@example.com", fullName: "Khách khác", phone: "0903333444" });
  const ownerCookie = customerToken(owner);
  const otherCookie = customerToken(other);
  const ownerOrder = await Order.create({
    customerId: owner.id, code: "CMP-OWNER-001", fullName: owner.fullName, phone: owner.phone,
    items: [], total: 500000, paymentStatus: "unpaid"
  });
  const otherOrder = await Order.create({
    customerId: other.id, code: "CMP-OTHER-001", fullName: other.fullName, phone: other.phone,
    items: [], total: 500000, paymentStatus: "unpaid"
  });

  await request(app).get("/api/v1/complaints").expect(401);
  const created = await request(app).post("/api/v1/complaints")
    .set("Cookie", ownerCookie)
    .send({ orderId: ownerOrder.id, subject: "Cần hỗ trợ đơn tour", content: "Tôi cần kiểm tra lại thông tin đặt tour.", category: "hotel" })
    .expect(201);
  const complaintId = created.body.data.id;
  assert.match(created.body.data.code, /^KN-\d{4}-\d{5}$/);
  assert.equal(created.body.data.category, "hotel");
  assert.equal(created.body.data.orderCode, "CMP-OWNER-001");
  assert.equal(created.body.data.status, "pending");
  assert.equal(created.body.data.history.length, 1);
  const persistedComplaint = await Complaint.findById(complaintId);
  assert.equal(persistedComplaint.priority, "medium");
  assert.equal(
    Math.round((persistedComplaint.dueAt.getTime() - persistedComplaint.createdAt.getTime()) / (60 * 60 * 1000)),
    48
  );
  assert.equal(Object.hasOwn(created.body.data, "assignedTo"), false);
  assert.equal(Object.hasOwn(created.body.data.history[0], "actor"), false);
  await request(app).post("/api/v1/complaints")
    .set("Cookie", ownerCookie)
    .send({ orderId: otherOrder.id, subject: "Đơn của người khác", content: "Tôi muốn gửi thay cho người khác." })
    .expect(404);
  const otherList = (await request(app).get("/api/v1/complaints").set("Cookie", otherCookie).expect(200)).body.data;
  assert.equal(otherList.total, 0);
  assert.deepEqual(otherList.items, []);
  await Complaint.create({
    customerId: owner.id,
    orderId: ownerOrder.id,
    orderCodeSnapshot: "DEMO-HIDDEN-001",
    customerNameSnapshot: "Khách mẫu",
    subject: "Dữ liệu mẫu chỉ dành cho admin",
    content: "Không hiển thị ở tài khoản khách hàng.",
    isDemo: true
  });
  const ownerList = (await request(app).get("/api/v1/complaints").set("Cookie", ownerCookie).expect(200)).body.data;
  assert.equal(ownerList.total, 1);
  assert.equal(ownerList.items[0].orderCode, "CMP-OWNER-001");

  await request(app).get("/api/v1/admin/operations/complaints").expect(401);
  const adminPath = "/api/v1/admin/operations/complaints";
  const restrictedRole = await Role.create({ name: "No complaint permission", permissions: [] });
  const restrictedAccount = await Account.create({
    fullName: "Viewer", email: "complaint-viewer@example.com",
    password: await bcrypt.hash(testCredential, 4), status: "active", role: restrictedRole.id
  });
  await request(app).get(adminPath).set("Cookie", token(restrictedAccount)).expect(403);
  const managerRole = await Role.create({ name: "Quản lý khiếu nại", permissions: ["setting-manage"] });
  const manager = await Account.create({
    fullName: "Quản lý tiếp nhận",
    email: "complaint-manager@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: managerRole.id
  });
  const initial = (await request(app).get(adminPath).set("Cookie", cookie).expect(200)).body.data;
  const crmComplaint = initial.items.find(item => item.id === complaintId);
  assert.ok(crmComplaint);
  assert.equal(crmComplaint.code, created.body.data.code);
  assert.equal(crmComplaint.category, "hotel");
  assert.equal(crmComplaint.orderCode, "CMP-OWNER-001");
  assert.equal(crmComplaint.customerName, "Khách khiếu nại");
  assert.equal(crmComplaint.history.length, 1);
  const demoComplaint = initial.items.find(item => item.isDemo);
  assert.ok(demoComplaint);
  assert.ok(initial.escalationAccounts.some(item => item.id === manager.id));
  await Complaint.create({
    customerId: owner.id,
    orderId: ownerOrder.id,
    subject: "Khiếu nại demo quá hạn",
    content: "Hồ sơ demo không được cộng vào số liệu vận hành.",
    status: "processing",
    dueAt: new Date(Date.now() - 60 * 60 * 1000),
    isDemo: true
  });
  const afterDemoMetrics = (await request(app).get(adminPath).set("Cookie", cookie).expect(200)).body.data.metrics;
  assert.deepEqual(afterDemoMetrics, initial.metrics);
  await request(app).patch(adminPath + "/" + demoComplaint.id)
    .set("Cookie", cookie)
    .send({ status: "processing", response: "Phản hồi dữ liệu mẫu.", version: demoComplaint.version })
    .expect(200);
  const CustomerNotice = require("../models/customer-notice.model");
  assert.equal(await CustomerNotice.countDocuments({ key: demoComplaint.id + ":complaint:1" }), 0);
  const codeSearch = (await request(app).get(adminPath).query({ keyword: "CMP-OWNER-001" }).set("Cookie", cookie).expect(200)).body.data;
  assert.equal(codeSearch.items.some(item => item.id === complaintId), true);
  await request(app).patch(adminPath + "/" + complaintId)
    .set("Cookie", cookie)
    .send({ status: "processing", response: "", priority: "urgent", category: "transport", internalNote: "Đã kiểm tra với nhà cung cấp.", dueAt: "2027-01-03T12:00:00.000Z", version: 0 })
    .expect(200);
  const assignedComplaint = await Complaint.findById(complaintId);
  assert.equal(assignedComplaint.priority, "urgent");
  assert.equal(assignedComplaint.category, "transport");
  assert.equal(assignedComplaint.internalNotes.length, 1);
  assert.equal(assignedComplaint.internalNotes[0].note, "Đã kiểm tra với nhà cung cấp.");
  assert.equal(assignedComplaint.assignedTo, require("jsonwebtoken").verify(cookie.slice("token=".length), process.env.JWT_SECRET).id);
  assert.ok(assignedComplaint.firstResponseAt instanceof Date);
  await request(app).post(adminPath + "/" + complaintId + "/escalate")
    .set("Cookie", cookie)
    .send({ toAccountId: restrictedAccount.id, reason: "Tài khoản này không có quyền quản lý.", version: 1 })
    .expect(400);
  const escalated = await request(app).post(adminPath + "/" + complaintId + "/escalate")
    .set("Cookie", cookie)
    .send({ toAccountId: manager.id, reason: "Vượt thẩm quyền bồi hoàn, cần quản lý quyết định.", version: 1 })
    .expect(200);
  assert.equal(escalated.body.data.version, 2);
  const escalatedComplaint = await Complaint.findById(complaintId);
  assert.equal(escalatedComplaint.assignedTo, manager.id);
  assert.equal(escalatedComplaint.escalationReason, "Vượt thẩm quyền bồi hoàn, cần quản lý quyết định.");
  const AdminNotification = require("../models/admin-notification.model");
  assert.equal(await AdminNotification.countDocuments({ recipientAccountId: manager.id, complaintId, kind: "complaint_escalated" }), 1);
  const escalationHistory = (await request(app).get("/api/v1/admin/operations/notifications?kind=complaint_escalated")
    .set("Cookie", cookie).expect(200)).body.data.notifications;
  assert.ok(escalationHistory.some(item => item.complaintId === complaintId));
  await request(app).patch(adminPath + "/" + complaintId)
    .set("Cookie", cookie)
    .send({ status: "resolved", response: "Đã kiểm tra và hỗ trợ đơn của chị.", version: 0 })
    .expect(409);
  await request(app).patch(adminPath + "/" + complaintId)
    .set("Cookie", cookie)
    .send({ status: "resolved", response: "Đã kiểm tra và hỗ trợ đơn của chị.", version: 2 })
    .expect(200);
  await request(app).patch(adminPath + "/" + complaintId)
    .set("Cookie", cookie)
    .send({ status: "processing", response: "", version: 3 })
    .expect(200);
  const customerUpdated = (await request(app).get("/api/v1/complaints")
    .set("Cookie", ownerCookie).expect(200)).body.data.items.find(item => item.id === complaintId);
  assert.equal(customerUpdated.status, "processing");
  assert.equal(customerUpdated.response, "Đã kiểm tra và hỗ trợ đơn của chị.");
  assert.equal(customerUpdated.history.length, 5);
  assert.equal(customerUpdated.history[3].response, "Đã kiểm tra và hỗ trợ đơn của chị.");
  assert.equal(Object.hasOwn(customerUpdated, "assignedTo"), false);
  assert.equal(Object.hasOwn(customerUpdated, "internalNotes"), false);
  assert.equal(JSON.stringify(customerUpdated).includes("Đã kiểm tra với nhà cung cấp."), false);
  assert.equal(new Date(customerUpdated.dueAt).toISOString(), "2027-01-03T12:00:00.000Z");
  const Audit = require("../models/operations.model").Audit;
  assert.equal(await Audit.countDocuments({ action: "complaint.reopened", entityId: complaintId }), 1);

  await request(app).patch(adminPath + "/" + complaintId)
    .set("Cookie", cookie)
    .send({ status: "resolved", response: "Đã hỗ trợ bổ sung theo đề nghị.", version: 4 })
    .expect(200);
  const resolvedForCustomer = (await request(app).get("/api/v1/complaints").set("Cookie", ownerCookie).expect(200)).body.data.items.find(item => item.id === complaintId);
  const customerReopen = await request(app).post("/api/v1/complaints/" + complaintId + "/reopen")
    .set("Cookie", ownerCookie)
    .send({ version: resolvedForCustomer.version, reason: "Tôi chưa hài lòng vì khách sạn chưa đổi phòng như cam kết." })
    .expect(200);
  assert.equal(customerReopen.body.data.status, "processing");
  const customerReopenedRecord = await Complaint.findById(complaintId);
  assert.equal(customerReopenedRecord.history.at(-1).action, "customer_reopened");
  await request(app).post("/api/v1/complaints/" + complaintId + "/reopen")
    .set("Cookie", ownerCookie)
    .send({ version: customerReopen.body.data.version, reason: "Yêu cầu mở lại khiếu nại đang xử lý." })
    .expect(409);
  await request(app).post("/api/v1/complaints/" + complaintId + "/reopen")
    .set("Cookie", otherCookie)
    .send({ version: customerReopen.body.data.version, reason: "Tôi muốn xem khiếu nại của người khác." })
    .expect(404);

  for(let index = 0; index < 20; index++) {
    await Complaint.create({
      customerId: owner.id, orderId: ownerOrder.id,
      subject: "Yêu cầu kiểm thử " + index,
      content: "Nội dung kiểm thử khiếu nại phân trang.",
      status: "pending",
      history: [{ status: "pending", actor: owner.id, at: new Date() }]
    });
  }
  const pageOne = (await request(app).get("/api/v1/complaints?page=1").set("Cookie", ownerCookie).expect(200)).body.data;
  const pageTwo = (await request(app).get("/api/v1/complaints?page=2").set("Cookie", ownerCookie).expect(200)).body.data;
  assert.equal(pageOne.total, 21);
  assert.equal(pageOne.items.length, 20);
  assert.equal(pageTwo.items.length, 1);
  assert.ok(pageTwo.items.every(item => !Object.hasOwn(item, "assignedTo") && item.history.every(event => !Object.hasOwn(event, "actor"))));
  await request(app).get("/api/v1/complaints?page=0").set("Cookie", ownerCookie).expect(400);
});

test("Mã khiếu nại cấp tuần tự an toàn khi nhiều yêu cầu chạy đồng thời", async () => {
  const { nextComplaintCode } = require("../controllers/client/complaint.controller");
  const codes = await Promise.all(
    Array.from({ length: 12 }, () => nextComplaintCode(new Date("2027-01-02T05:00:00.000Z")))
  );
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.every(code => /^KN-2027-\d{5}$/.test(code)));
  const values = codes.map(code => Number(code.slice(-5))).sort((left, right) => left - right);
  assert.deepEqual(values, Array.from({ length: 12 }, (_, index) => values[0] + index));
});

test("CRM tra lịch sử khách theo số điện thoại có phân trang, quyền và DTO giới hạn", async () => {
  const phone = "0907654321";
  const linkedCustomer = await CustomerAccount.create({
    email: "history-linked@example.com",
    fullName: "Khách lịch sử",
    phone
  });
  const sharedPhoneCustomer = await CustomerAccount.create({
    email: "history-shared-phone@example.com",
    fullName: "Khách dùng chung số",
    phone
  });
  const CustomerProfile = require("../models/operations.model").Customer;
  await CustomerProfile.create({
    phone,
    name: "Khách CRM",
    notes: "Ghi chú nội bộ",
    owner: "staff-internal-id"
  });

  const historyOrders = Array.from({ length: 23 }, (_, index) => ({
    code: "HISTORY-" + String(index + 1).padStart(3, "0"),
    fullName: "Khách lịch sử",
    phone: index < 20 ? phone : "0901111000",
    customerId: index < 20 ? "" : index === 20 ? linkedCustomer.id : sharedPhoneCustomer.id,
    items: [{
      tourId: tour.id,
      locationFrom: city.id,
      name: "Tour lịch sử " + index,
      quantityAdult: 1,
      quantityChildren: 0,
      quantityBaby: 0,
      avatar: "internal-image.jpg",
      priceNewAdult: 999999
    }],
    total: 1000000 + index,
    paidAmount: 100000,
    paymentStatus: "unpaid",
    status: "initial",
    createdAt: new Date(Date.now() - index * 1000),
    updatedAt: new Date(Date.now() - index * 1000)
  }));
  historyOrders.push({
    code: "HISTORY-DELETED",
    fullName: "Khách lịch sử",
    phone,
    items: [],
    total: 300000,
    deleted: true
  });
  await Order.insertMany(historyOrders);

  const path = "/api/v1/admin/operations/customer/" + phone;
  await request(app).get(path).expect(401);
  const restrictedRole = await Role.create({
    name: "No operations permission",
    permissions: []
  });
  const restrictedAccount = await Account.create({
    fullName: "Viewer",
    email: "history-viewer@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: restrictedRole.id
  });
  await request(app).get(path).set("Cookie", token(restrictedAccount)).expect(403);
  await request(app).get("/api/v1/admin/operations/customer/123").set("Cookie", cookie).expect(400);
  await request(app).get(path + "?page=0").set("Cookie", cookie).expect(400);
  await request(app).get(path + "?page=invalid").set("Cookie", cookie).expect(400);

  const first = (await request(app).get(path + "?page=1").set("Cookie", cookie).expect(200)).body.data;
  assert.equal(first.orderCount, 23);
  assert.equal(first.page, 1);
  assert.equal(first.pageSize, 20);
  assert.equal(first.pageCount, 2);
  assert.equal(first.orders.length, 20);
  assert.equal(first.orders[0].code, "HISTORY-001");
  assert.equal(first.profile.name, "Khách CRM");
  assert.equal(first.profile.pipelineStage, "lead");
  assert.equal(first.profile.source, "other");
  assert.equal(first.profile.estimatedValue, 0);
  assert.equal(Object.hasOwn(first.profile, "owner"), false);
  assert.equal(Object.hasOwn(first.profile, "id"), false);
  assert.equal(Object.hasOwn(first.profile, "_id"), false);
  assert.equal(Object.hasOwn(first.orders[0], "email"), false);
  assert.equal(Object.hasOwn(first.orders[0], "note"), false);
  assert.equal(Object.hasOwn(first.orders[0].items[0], "avatar"), false);
  assert.equal(Object.hasOwn(first.orders[0].items[0], "priceNewAdult"), false);

  const second = (await request(app).get(path + "?page=2").set("Cookie", cookie).expect(200)).body.data;
  assert.equal(second.orderCount, 23);
  assert.equal(second.orders.length, 3);
  assert.deepEqual(second.orders.map(order => order.code), [
    "HISTORY-021",
    "HISTORY-022",
    "HISTORY-023"
  ]);
  assert.equal(second.orders.every(order => order.phone === "0901111000"), true);
});

test("CRM 360 tổng hợp nghiệp vụ và chỉ cấp dữ liệu thanh toán theo quyền", async () => {
  const phone = "0904567890";
  const linkedCustomer = await CustomerAccount.create({
    email: "crm-360@example.com",
    fullName: "Khách CRM 360",
    phone,
    pointsSpent: 10
  });
  const CustomerProfile = require("../models/operations.model").Customer;
  await CustomerProfile.create({
    phone,
    name: "Khách CRM 360",
    notes: "Ưu tiên phòng tầng thấp.",
    followUpAt: new Date(Date.now() + 86400000),
    followUpStatus: "pending",
    owner: account.id
  });
  await Order.create({
    code: "CRM360-PHONE-ONLY",
    fullName: "Khách CRM 360",
    phone,
    items: [],
    total: 250000,
    paymentStatus: "unpaid",
    status: "initial",
    createdAt: new Date(Date.now() - 7 * 86400000)
  });
  await Order.create({
    code: "CRM360-ACCOUNT-ONLY",
    customerId: linkedCustomer.id,
    fullName: linkedCustomer.fullName,
    phone: "0900000000",
    items: [],
    total: 500000,
    paidAmount: 500000,
    paymentStatus: "paid",
    status: "cancel",
    createdAt: new Date(Date.now() - 6 * 86400000)
  });
  const order = await Order.create({
    code: "CRM360-001",
    customerId: linkedCustomer.id,
    fullName: linkedCustomer.fullName,
    phone,
    items: [{ tourId: tour.id, locationFrom: city.id, name: "Tour CRM 360", quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }],
    total: 1000000,
    paidAmount: 1000000,
    paymentMethod: "money",
    paymentStatus: "paid",
    status: "done",
    paidAt: new Date()
  });
  await Payment.create({
    orderId: order.id,
    provider: "manual",
    reference: "CRM360-PAY-001",
    amount: 1000000,
    status: "paid",
    paidAt: new Date()
  });
  const { Refund } = require("../models/operations.model");
  await Refund.create({ orderId: order.id, amount: 100000, reason: "Hoàn một phần", status: "completed" });
  const personalVoucher = await require("../models/customer-voucher.model").create({
    code: "CRM360-POINT-001",
    customerId: linkedCustomer.id,
    percent: 5,
    pointsCost: 100,
    maxDiscount: 200000,
    expiresAt: new Date(Date.now() + 86400000)
  });
  const review = await require("../models/review.model").create({
    targetType: "tour",
    targetId: tour.id,
    targetTitle: "Tour CRM 360",
    authorName: linkedCustomer.fullName,
    content: "Hướng dẫn viên hỗ trợ nhiệt tình.",
    rating: 5,
    verifiedOrderId: order.id,
    verifiedCustomerId: linkedCustomer.id
  });
  await require("../models/complaint.model").create({
    customerId: linkedCustomer.id,
    orderId: order.id,
    code: "KN-2027-00020",
    subject: "Cần kiểm tra phòng",
    content: "Khách cần xác nhận lại hạng phòng.",
    category: "hotel",
    status: "processing"
  });
  await require("../models/review-care-case.model").create({
    reviewId: review.id,
    orderId: String(order.id),
    customerId: linkedCustomer.id,
    customerName: linkedCustomer.fullName,
    targetTitle: "Tour CRM 360",
    triggerRating: 2,
    reviewRating: 2,
    reviewContent: "Khách có phản ánh cần nhân viên theo dõi.",
    status: "new",
    priority: "high",
    dueAt: new Date(Date.now() + 86400000)
  });

  const basePath = "/api/v1/admin/operations/customer/" + phone + "/360";
  const adminView = (await request(app).get(basePath).set("Cookie", cookie).expect(200)).body.data;
  assert.equal(adminView.summary.totalOrders, 3);
  assert.equal(adminView.summary.completedTours, 1);
  assert.equal(adminView.summary.totalSpend, 900000);
  assert.equal(adminView.summary.availablePoints, 80);
  assert.equal(adminView.summary.availableVouchers, 1);
  assert.equal(adminView.summary.averageRating, 5);
  assert.equal(adminView.summary.openComplaints, 1);
  assert.equal(adminView.orders[0].code, "CRM360-001");
  assert.deepEqual(new Set(adminView.orders.map(item => item.code)), new Set([
    "CRM360-001",
    "CRM360-PHONE-ONLY",
    "CRM360-ACCOUNT-ONLY"
  ]));
  assert.equal(adminView.payments[0].refundedAmount, 100000);
  assert.equal(adminView.notes.text, "Ưu tiên phòng tầng thấp.");
  assert.equal(adminView.careHistory[0].targetTitle, "Tour CRM 360");

  const operationsRole = await Role.create({ name: "CRM vận hành", permissions: ["operations-manage"] });
  const operationsAccount = await Account.create({
    fullName: "Nhân viên CRM",
    email: "crm-operations@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: operationsRole.id
  });
  const operationsView = (await request(app).get(basePath).set("Cookie", token(operationsAccount)).expect(200)).body.data;
  assert.equal(operationsView.notes.text, "Ưu tiên phòng tầng thấp.");
  assert.equal(Object.hasOwn(operationsView, "payments"), false);
  assert.equal(Object.hasOwn(operationsView.summary, "totalSpend"), false);
  assert.equal(Object.hasOwn(operationsView.orders[0], "paidAmount"), false);
  assert.equal(Object.hasOwn(operationsView.orders[0], "paymentStatus"), false);
  const legacyOperationsView = (await request(app).get("/api/v1/admin/operations/customer/" + phone)
    .set("Cookie", token(operationsAccount)).expect(200)).body.data;
  assert.equal(Object.hasOwn(legacyOperationsView.orders[0], "total"), false);
  assert.equal(Object.hasOwn(legacyOperationsView.orders[0], "paidAmount"), false);

  const financeRole = await Role.create({ name: "CRM kế toán", permissions: ["finance-reconcile"] });
  const financeAccount = await Account.create({
    fullName: "Kế toán CRM",
    email: "crm-finance@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: financeRole.id
  });
  const financeView = (await request(app).get(basePath).set("Cookie", token(financeAccount)).expect(200)).body.data;
  assert.equal(financeView.summary.totalSpend, 900000);
  assert.equal(financeView.payments[0].orderCode, "CRM360-001");
  assert.equal(Object.hasOwn(financeView, "notes"), false);
  assert.equal(Object.hasOwn(financeView, "complaints"), false);
  assert.equal(Object.hasOwn(financeView.profile, "preferences"), false);

  const deniedRole = await Role.create({ name: "Không có quyền CRM", permissions: ["tour-view"] });
  const deniedAccount = await Account.create({
    fullName: "Người xem tour",
    email: "crm-denied@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: deniedRole.id
  });
  await request(app).get(basePath).set("Cookie", token(deniedAccount)).expect(403);
  assert.equal(personalVoucher.code, "CRM360-POINT-001");
});

test("Đối soát công nợ tính đúng số dư, lọc theo hạn, tìm khách và xuất CSV", async () => {
  const overdue = await Order.create({
    code: "REC-OVER-001",
    fullName: "Nguyễn An",
    phone: "0901111111",
    items: [],
    total: 1000000,
    paidAmount: 300000,
    paymentStatus: "unpaid",
    paymentMethod: "bank",
    paymentPlan: "deposit",
    balanceDueAt: new Date(Date.now() - 86400000)
  });
  await Payment.create({
    orderId: overdue._id,
    provider: "manual",
    reference: "REC-PAY-001",
    providerTransaction: "REC-PAY-001",
    amount: 300000,
    status: "paid",
    paidAt: new Date()
  });
  await Order.create({
    code: "REC-SOON-002",
    fullName: "Trần Bình",
    phone: "0902222222",
    items: [],
    total: 900000,
    paymentStatus: "unpaid",
    balanceDueAt: new Date(Date.now() + 3 * 86400000)
  });
  await Order.create({
    code: "REC-CANCEL-003",
    fullName: "Đơn đã hủy",
    phone: "0903333333",
    items: [],
    total: 500000,
    paymentStatus: "unpaid",
    status: "cancel"
  });

  const all = (await admin("get", "receivables").expect(200)).body.data;
  assert.equal(all.count, 2);
  assert.equal(all.balance, 1600000);
  assert.equal(all.overdueCount, 1);
  assert.equal(all.overdueBalance, 700000);
  assert.equal(all.dueSoonCount, 1);
  assert.equal(all.dueSoonBalance, 900000);
  assert.equal(all.unpaidCount, 1);
  assert.equal(all.partialCount, 1);
  assert.equal(all.items.find(item => item.code === "REC-OVER-001").payments.length, 1);

  const filtered = (await admin("get", "receivables?filter=overdue&q=REC-OVER-001").expect(200)).body.data;
  assert.equal(filtered.filteredCount, 1);
  assert.equal(filtered.items[0].balance, 700000);
  assert.equal((await admin("get", "receivables?filter=unpaid").expect(200)).body.data.filteredCount, 1);
  assert.equal((await admin("get", "receivables?filter=due-soon").expect(200)).body.data.items[0].code, "REC-SOON-002");
  await admin("get", "receivables?filter=unknown").expect(400);
  await request(app).get("/api/v1/admin/business/receivables").expect(401);

  const excel = await admin("get", "receivables/export?filter=overdue").buffer(true).parse(binaryParser).expect(200);
  assert.match(excel.headers["content-type"], /spreadsheetml\.sheet/);
  assert.match(excel.headers["content-disposition"], /bao-cao-cong-no-khach-hang\.xlsx/);
  assert.equal(excel.body.subarray(0, 2).toString(), "PK");
  const overdueWorkbook = new (require("exceljs").Workbook)();
  await overdueWorkbook.xlsx.load(excel.body);
  assert.deepEqual(overdueWorkbook.worksheets.map(sheet => sheet.name), ["Tổng quan", "Chi tiết công nợ"]);
  assert.equal(overdueWorkbook.getWorksheet("Tổng quan").getCell("B8").value, 700000);
  assert.equal(overdueWorkbook.getWorksheet("Tổng quan").getCell("C8").value, 1);
  assert.equal(overdueWorkbook.getWorksheet("Chi tiết công nợ").getCell("H5").value, "Quá hạn · đã thu một phần");
  assert.equal(overdueWorkbook.getWorksheet("Chi tiết công nợ").getCell("F6").value, 700000);
  assert.equal(overdueWorkbook.getWorksheet("Chi tiết công nợ").pageSetup.orientation, "landscape");
  const formulaOrder = await Order.create({ code: "REC-FORMULA-004", fullName: "=1+1", phone: "0904444444", items: [], total: 450000, paymentStatus: "unpaid" });
  assert.ok(formulaOrder.id);
  const safeExcel = await admin("get", "receivables/export?q=%3D1%2B1").buffer(true).parse(binaryParser).expect(200);
  const workbook = new (require("exceljs").Workbook)();
  await workbook.xlsx.load(safeExcel.body);
  assert.equal(workbook.getWorksheet("Chi tiết công nợ").getCell("A5").value, "REC-FORMULA-004");
  assert.equal(workbook.getWorksheet("Chi tiết công nợ").getCell("B5").value, "=1+1");

});

test("Kế toán chỉ có quyền đối soát; kết quả xử lý được ghi lịch sử và chặn xác nhận hoàn chưa hoàn tất", async () => {
  const order = await Order.create({
    code: "RECON-SIM-001",
    fullName: "Khách đối soát",
    phone: "0907777000",
    items: [],
    total: 800000,
    paidAmount: 300000,
    paymentStatus: "unpaid",
    paymentMethod: "bank",
    paymentReview: true
  });
  await Payment.create({
    orderId: order.id,
    provider: "manual",
    reference: "RECON-REF-001",
    providerTransaction: "BANK-REF-001",
    amount: 300000,
    status: "paid",
    paidAt: new Date()
  });
  const pendingPayment = await Payment.create({
    orderId: order.id,
    provider: "manual",
    reference: "RECON-PENDING-001",
    amount: 500000,
    status: "pending"
  });
  const template = await request(app)
    .post("/api/v1/admin/setting/role/accountant-template")
    .set("Cookie", cookie)
    .send({})
    .expect(201);
  assert.match(template.body.message, /Kế toán/);
  const accountantRole = await Role.findOne({ name: "Kế toán" });
  assert.deepEqual(accountantRole.permissions, ["finance-reconcile"]);
  const accountant = await Account.create({
    fullName: "Kế toán đối soát",
    email: "accounting@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: accountantRole.id
  });
  const accountantCookie = token(accountant);
  const base = "/api/v1/admin/reconciliation";
  const landing = await request(app).get("/api/v1/admin").set("Cookie", accountantCookie).expect(200);
  assert.equal(landing.body.redirect, "/admin/reconciliation/list");
  await request(app).get(base + "/list").set("Cookie", cookie).expect(200);
  const open = await request(app).get(base + "/list?status=open&q=RECON-SIM-001")
    .set("Cookie", accountantCookie).expect(200);
  assert.equal(open.body.data.openCount, 1);
  assert.equal(open.body.data.openAmount, 300000);
  assert.ok(open.body.data.items[0].payments.some(payment => payment.providerTransaction === "BANK-REF-001"));
  const documents = await request(app)
    .get(base + "/list?status=documents&paymentStatus=paid&q=RECON-SIM-001")
    .set("Cookie", accountantCookie)
    .expect(200);
  assert.equal(documents.body.data.documents.length, 1);
  assert.equal(documents.body.data.documents[0].reference, "RECON-REF-001");
  assert.equal(documents.body.data.documents[0].orderCode, "RECON-SIM-001");
  const today = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dateFiltered = await request(app)
    .get(base + "/list?status=documents&paymentStatus=paid&from=" + today + "&to=" + today)
    .set("Cookie", accountantCookie)
    .expect(200);
  assert.equal(dateFiltered.body.data.documents.length, 1);
  const allDocuments = await request(app)
    .get(base + "/list?status=documents&paymentStatus=all&q=RECON-SIM-001")
    .set("Cookie", accountantCookie)
    .expect(200);
  assert.equal(allDocuments.body.data.documents.length, 2);
  await request(app).get(base + "/list?status=documents&from=2027-02-30")
    .set("Cookie", accountantCookie).expect(400);
  const receiptPdf = await request(app)
    .get(base + "/payments/" + documents.body.data.documents[0].id + "/receipt.pdf")
    .set("Cookie", accountantCookie)
    .buffer(true)
    .parse(binaryParser)
    .expect(200);
  assert.match(receiptPdf.headers["content-type"], /application\/pdf/);
  assert.equal(receiptPdf.body.subarray(0, 4).toString(), "%PDF");
  await request(app).get(base + "/payments/" + pendingPayment.id + "/receipt.pdf")
    .set("Cookie", accountantCookie).expect(404);
  await request(app).get(base + "/payments/" + documents.body.data.documents[0].id + "/receipt.pdf")
    .expect(401);
  await request(app).get("/api/v1/admin/order/list").set("Cookie", accountantCookie).expect(403);
  await request(app).get("/api/v1/admin/business/payables").set("Cookie", accountantCookie).expect(403);
  await request(app).get("/api/v1/admin/setting/role/list").set("Cookie", accountantCookie).expect(403);
  await request(app).post(base + "/" + order.id + "/resolve").set("Cookie", accountantCookie)
    .send({ resolution: "refund-completed", note: "Đã kiểm tra hồ sơ hoàn tiền." }).expect(409);
  await request(app).post(base + "/" + order.id + "/resolve").set("Cookie", accountantCookie)
    .send({ resolution: "no-refund-required", note: "Đã đối chiếu chứng từ ngân hàng." }).expect(200);
  const resolved = await request(app).get(base + "/list?status=resolved")
    .set("Cookie", accountantCookie).expect(200);
  assert.equal(resolved.body.data.total, 1);
  assert.equal(resolved.body.data.items[0].resolution, "no-refund-required");
  assert.equal(resolved.body.data.items[0].resolutionNote, "Đã đối chiếu chứng từ ngân hàng.");
  await request(app).post(base + "/" + order.id + "/resolve").set("Cookie", accountantCookie)
    .send({ resolution: "no-refund-required", note: "Đối soát lần hai không được." }).expect(409);
  await request(app).get(base + "/list").expect(401);
  assert.equal(await require("../models/operations.model").Audit.countDocuments({ action: "payment.reconciled", entityId: order.id }), 1);
  assert.equal((await Order.findById(order.id)).paymentReview, false);
});



test("Công nợ đối tác tạo, lọc, ghi nhiều lần chi, chặn chi trùng/vượt và xuất Excel an toàn", async () => {
  const partner = await Partner.create({ type: "supplier", name: "Nhà cung cấp mô phỏng" });
  const dueAt = new Date(Date.now() - 86400000);
  const created = await admin("post", "payables").send({
    partnerId: partner.id, tourId: tour.id, reference: "PAY-SIM-001", amount: 100000, dueAt
  }).expect(201);
  const payableId = created.body.data._id;
  await admin("post", "payables").send({
    partnerId: partner.id, tourId: tour.id, reference: "PAY-SIM-001", amount: 100000, dueAt
  }).expect(409);
  await admin("post", "payables/" + payableId + "/payments").send({
    reference: "BANK-REC-001", amount: 40000
  }).expect(200);
  await admin("post", "payables/" + payableId + "/payments").send({
    reference: "BANK-REC-001", amount: 1000
  }).expect(409);
  await admin("post", "payables/" + payableId + "/payments").send({
    reference: "BANK-REC-002", amount: 70000
  }).expect(409);

  const partial = (await admin("get", "payables?filter=partial&q=Nhà%20cung%20cấp").expect(200)).body.data;
  assert.equal(partial.filteredCount, 1);
  assert.equal(partial.items[0].partnerName, "Nhà cung cấp mô phỏng");
  assert.equal(partial.items[0].tourName, tour.name);
  assert.equal(partial.items[0].balance, 60000);
  assert.equal(partial.items[0].payments.length, 1);
  assert.equal(partial.overdueCount, 1);
  assert.equal(partial.overdueBalance, 60000);

  await admin("post", "payables/" + payableId + "/payments").send({
    reference: "BANK-REC-002", amount: 60000
  }).expect(200);
  const paid = (await admin("get", "payables?filter=paid").expect(200)).body.data;
  assert.equal(paid.filteredCount, 1);
  assert.equal(paid.items[0].balance, 0);
  assert.equal(paid.items[0].payments.length, 2);
  await admin("get", "payables?filter=invalid").expect(400);
  await admin("get", "payables?page=0").expect(400);
  await request(app).get("/api/v1/admin/business/payables").expect(401);
  await request(app).get("/api/v1/admin/business/payables").set("Cookie", token(await Account.create({ fullName: "Viewer", email: "viewer@example.com", password: await bcrypt.hash(testCredential, 4), status: "active", role: (await Role.create({ name: "No business permission", permissions: [] })).id }))).expect(403);

  await admin("post", "payables").send({
    partnerId: partner.id, tourId: tour.id, reference: "=ABC-TEST",
    amount: 10000, dueAt: new Date(Date.now() + 86400000)
  }).expect(201);
  const excel = await admin("get", "payables/export?q=%3DABC-TEST").buffer(true).parse(binaryParser).expect(200);
  assert.ok(excel.headers["content-type"].includes("spreadsheetml.sheet"));
  assert.equal(excel.body.subarray(0, 2).toString(), "PK");
  const workbook = new (require("exceljs").Workbook)();
  await workbook.xlsx.load(excel.body);
  assert.equal(workbook.getWorksheet("Báo cáo").getCell("A5").value, "=ABC-TEST");
});

test("Đề nghị chi tách khỏi sổ đã chi và chỉ kế toán có thể duyệt", async () => {
  const partner = await Partner.create({ type: "supplier", name: "Nhà cung cấp đề nghị chi" });
  const payable = (await admin("post", "payables").send({
    partnerId: partner.id,
    tourId: tour.id,
    reference: "PAY-APPROVAL-001",
    amount: 1000000,
    dueAt: new Date(Date.now() + 7 * 86400000)
  }).expect(201)).body.data;

  const businessRole = await Role.create({
    name: "Nhân viên đề nghị chi",
    permissions: ["business-manage"]
  });
  const businessAccount = await Account.create({
    fullName: "Nhân viên kinh doanh",
    email: "payable-requester@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: businessRole.id
  });
  const financeRole = await Role.create({
    name: "Kế toán duyệt chi",
    permissions: ["finance-reconcile"]
  });
  const financeAccount = await Account.create({
    fullName: "Kế toán duyệt chi",
    email: "payable-approver@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: financeRole.id
  });
  const businessCookie = token(businessAccount);
  const financeCookie = token(financeAccount);
  const approvalBase = "/api/v1/admin/payable-approval";
  const requestBase = "/api/v1/admin/business/payables/" + payable._id + "/payment-requests";
  const requestBody = {
    reference: "PAY-REQUEST-001",
    amount: 700000,
    note: "Thanh toán theo biên bản nghiệm thu."
  };

  await request(app).get(approvalBase + "/list").expect(401);
  await request(app).get(approvalBase + "/list").set("Cookie", businessCookie).expect(403);
  await request(app).post(requestBase).send(requestBody).expect(401);
  await request(app).post(requestBase).set("Cookie", financeCookie).send(requestBody).expect(403);
  const duplicated = await Promise.all([
    request(app).post(requestBase).set("Cookie", businessCookie).send(requestBody),
    request(app).post(requestBase).set("Cookie", businessCookie).send(requestBody)
  ]);
  assert.ok(duplicated.every(result => [200, 201].includes(result.status)));
  assert.equal(String(duplicated[0].body.data.id), String(duplicated[1].body.data.id));
  await request(app).post(requestBase).set("Cookie", businessCookie).send({
    reference: "PAY-REQUEST-OVER-001",
    amount: 301000,
    note: "Đề nghị vượt số dư còn lại."
  }).expect(409);
  await request(app).post("/api/v1/admin/business/payables/" + payable._id + "/payments")
    .set("Cookie", businessCookie)
    .send({ reference: "PAY-DIRECT-BYPASS-001", amount: 1 })
    .expect(403);
  await admin("post", "payables/" + payable._id + "/payments")
    .send({ reference: "PAY-DIRECT-OVER-PENDING-001", amount: 400000 })
    .expect(409);

  const beforeApproval = await Payable.findById(payable._id).lean();
  assert.equal(beforeApproval.paid, 0);
  assert.equal(beforeApproval.paymentRequests.length, 1);
  assert.equal(beforeApproval.paymentRequests[0].status, "pending");
  const pending = await request(app)
    .get(approvalBase + "/list?status=pending")
    .set("Cookie", financeCookie)
    .expect(200);
  assert.equal(pending.body.data.counts.pending, 1);
  assert.equal(pending.body.data.requests[0].requestedBy, businessAccount.fullName);
  assert.equal(pending.body.data.requests[0].balance, 1000000);

  const requestId = String(duplicated[0].body.data.id);
  const approveUrl = approvalBase + "/" + payable._id + "/requests/" + requestId + "/approve";
  const approvals = await Promise.all([
    request(app).post(approveUrl).set("Cookie", financeCookie).send({ note: "Đã kiểm tra đủ chứng từ." }),
    request(app).post(approveUrl).set("Cookie", financeCookie).send({ note: "Đã kiểm tra đủ chứng từ." })
  ]);
  assert.ok(approvals.every(result => result.status === 200));
  const afterApproval = await Payable.findById(payable._id).lean();
  assert.equal(afterApproval.paid, 700000);
  assert.equal(afterApproval.payments.length, 1);
  assert.equal(afterApproval.payments[0].reference, requestBody.reference);
  assert.equal(afterApproval.paymentRequests[0].status, "approved");
  await request(app).post(approvalBase + "/" + payable._id + "/requests/" + requestId + "/reject")
    .set("Cookie", financeCookie).send({ note: "Không còn áp dụng." }).expect(409);

  const secondPayable = (await admin("post", "payables").send({
    partnerId: partner.id,
    tourId: tour.id,
    reference: "PAY-APPROVAL-002",
    amount: 500000,
    dueAt: new Date(Date.now() + 7 * 86400000)
  }).expect(201)).body.data;
  const rejectedRequest = await request(app)
    .post("/api/v1/admin/business/payables/" + secondPayable._id + "/payment-requests")
    .set("Cookie", businessCookie)
    .send({ reference: "PAY-REQUEST-REJECT-001", amount: 300000, note: "Thanh toán phần đã nghiệm thu." })
    .expect(201);
  const rejectUrl = approvalBase + "/" + secondPayable._id + "/requests/" + rejectedRequest.body.data.id + "/reject";
  await request(app).post(rejectUrl).set("Cookie", financeCookie).send({ note: "" }).expect(400);
  await request(app).post(rejectUrl).set("Cookie", financeCookie)
    .send({ note: "Thiếu biên bản nghiệm thu." }).expect(200);
  await request(app).post(rejectUrl).set("Cookie", financeCookie)
    .send({ note: "Gửi lại cùng thao tác." }).expect(200);
  const afterRejection = await Payable.findById(secondPayable._id).lean();
  assert.equal(afterRejection.paid, 0);
  assert.equal(afterRejection.payments.length, 0);
  assert.equal(afterRejection.paymentRequests[0].status, "rejected");

  const history = await request(app).get(approvalBase + "/list?status=all")
    .set("Cookie", financeCookie).expect(200);
  assert.equal(history.body.data.counts.approved, 1);
  assert.equal(history.body.data.counts.rejected, 1);
  assert.equal(history.body.data.requests.length, 2);
});

test("Hai đề nghị chi đồng thời không thể giữ vượt số dư công nợ", async () => {
  const partner = await Partner.create({ type: "supplier", name: "Nhà cung cấp cạnh tranh đề nghị" });
  const payable = (await admin("post", "payables").send({
    partnerId: partner.id,
    tourId: tour.id,
    reference: "PAY-REQUEST-RACE-001",
    amount: 1000000,
    dueAt: new Date(Date.now() + 7 * 86400000)
  }).expect(201)).body.data;
  const role = await Role.create({ name: "Nhân viên lập đề nghị", permissions: ["business-manage"] });
  const requester = await Account.create({
    fullName: "Người lập đề nghị",
    email: "payable-race-requester@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: role.id
  });
  const url = "/api/v1/admin/business/payables/" + payable._id + "/payment-requests";
  const results = await Promise.all([
    request(app).post(url).set("Cookie", token(requester)).send({
      reference: "PAY-REQUEST-RACE-A",
      amount: 600000,
      note: "Đề nghị chi thứ nhất."
    }),
    request(app).post(url).set("Cookie", token(requester)).send({
      reference: "PAY-REQUEST-RACE-B",
      amount: 600000,
      note: "Đề nghị chi thứ hai."
    })
  ]);
  assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
  const saved = await Payable.findById(payable._id).lean();
  assert.equal(saved.paymentRequests.filter(item => item.status === "pending").length, 1);
  assert.equal(saved.paymentRequests[0].amount, 600000);
  assert.equal(saved.paid, 0);
});

test("Chi phí thực tế liên kết một công nợ, giữ số liệu nguồn và chặn sửa tài chính", async () => {
  const partner = await Partner.create({ type: "supplier", name: "Nhà xe gắn với chi phí" });
  const expenseBody = {
    tourId: tour.id,
    departureId: "",
    partnerId: partner.id,
    sourceServiceId: "",
    quantity: 0,
    title: "Thuê xe đoàn Hà Giang",
    planned: 500000,
    actual: 460000,
    incurredAt: "2027-01-15",
    notes: "Đã nhận hóa đơn."
  };
  const expense = (await admin("post", "expenses").send(expenseBody).expect(200)).body.data;
  const dueAt = "2027-01-30";
  const requestBody = {
    expenseId: expense.id,
    reference: "PAY-FROM-EXP-001",
    dueAt
  };

  await request(app).post("/api/v1/admin/business/payables/from-expense")
    .send(requestBody).expect(401);
  const viewerRole = await Role.create({ name: "Chỉ xem công nợ nguồn", permissions: [] });
  const viewer = await Account.create({
    fullName: "Người chỉ xem",
    email: "expense-payable-viewer@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: viewerRole.id
  });
  await request(app).post("/api/v1/admin/business/payables/from-expense")
    .set("Cookie", token(viewer)).send(requestBody).expect(403);
  await admin("post", "payables/from-expense").send({
    ...requestBody,
    amount: 1,
    partnerId: "000000000000000000000000",
    tourId: "000000000000000000000000"
  }).expect(400);
  assert.equal(await Payable.countDocuments(), 0);

  const responses = await Promise.all([
    admin("post", "payables/from-expense").send(requestBody),
    admin("post", "payables/from-expense").send(requestBody)
  ]);
  assert.ok(responses.every((response) => [200, 201].includes(response.status)));
  assert.equal(String(responses[0].body.data._id), String(responses[1].body.data._id));
  const payable = responses[0].body.data;
  assert.equal(payable.partnerId, partner.id);
  assert.equal(payable.tourId, tour.id);
  assert.equal(payable.amount, expenseBody.actual);
  assert.equal(String(payable.sourceExpenseId), expense.id);
  assert.equal(payable.sourceExpenseTitle, expenseBody.title);
  assert.equal(await Payable.countDocuments({ sourceExpenseId: expense.id }), 1);

  const linkedExpense = await Expense.findById(expense.id);
  assert.equal(linkedExpense.payableId, String(payable._id));
  const list = (await admin("get", "list").expect(200)).body.data;
  assert.equal(list.expenses.find((item) => item.id === expense.id).payableId, String(payable._id));

  await admin("patch", "expenses/" + expense.id).send({
    ...expenseBody,
    actual: expenseBody.actual + 1
  }).expect(409);
  await admin("patch", "expenses/" + expense.id).send({
    ...expenseBody,
    notes: "Bổ sung ghi chú không thay đổi số liệu công nợ."
  }).expect(200);
  await admin("delete", "expenses/" + expense.id).expect(409);

  await admin("post", "payables/" + payable._id + "/payments").send({
    reference: "BANK-FROM-EXP-001",
    amount: expenseBody.actual
  }).expect(200);
  assert.equal((await Expense.findById(expense.id)).actual, expenseBody.actual);
  assert.equal((await Payable.findById(payable._id)).paid, expenseBody.actual);
});

test("Không tạo công nợ từ chi phí thiếu nhà cung cấp hoặc chưa ghi thực chi", async () => {
  const partner = await Partner.create({ type: "supplier", name: "Nhà cung cấp mẫu" });
  const zeroActual = (await admin("post", "expenses").send({
    tourId: tour.id,
    departureId: "",
    partnerId: partner.id,
    sourceServiceId: "",
    quantity: 0,
    title: "Chi phí chưa có thực chi",
    planned: 100000,
    actual: 0,
    incurredAt: "2027-01-15",
    notes: ""
  }).expect(200)).body.data;
  const noPartner = (await admin("post", "expenses").send({
    tourId: tour.id,
    departureId: "",
    partnerId: "",
    sourceServiceId: "",
    quantity: 0,
    title: "Chi phí nội bộ",
    planned: 100000,
    actual: 90000,
    incurredAt: "2027-01-15",
    notes: ""
  }).expect(200)).body.data;

  await admin("post", "payables/from-expense").send({
    expenseId: zeroActual.id,
    reference: "PAY-ZERO-001",
    dueAt: "2027-01-30"
  }).expect(400);
  await admin("post", "payables/from-expense").send({
    expenseId: noPartner.id,
    reference: "PAY-NOPARTNER-001",
    dueAt: "2027-01-30"
  }).expect(400);
  await admin("post", "payables/from-expense").send({
    expenseId: "000000000000000000000000",
    reference: "PAY-MISSING-001",
    dueAt: "2027-01-30"
  }).expect(404);
  await admin("post", "payables/from-expense").send({
    expenseId: zeroActual.id,
    reference: "PAY-BAD-DATE-001",
    dueAt: "không phải ngày"
  }).expect(400);
  assert.equal(await Payable.countDocuments(), 0);
});

test("Fixture chi phí/công nợ demo có khoản chưa liên kết và chỉ tạo dữ liệu giả lập", () => {
  const { buildExpensePayableDemo } = require("../fixtures/expense-payable-demo");
  const demo = buildExpensePayableDemo({
    partnerIds: Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(24, "0")),
    tourIds: [tour.id]
  });
  assert.equal(demo.expenses.length, 12);
  assert.equal(demo.payables.length, 8);
  assert.equal(demo.expenses.filter((expense) => expense.isDemo).length, 12);
  assert.equal(demo.payables.filter((payable) => payable.isDemo).length, 8);
  assert.equal(demo.expenses.filter((expense) => expense.actual > 0).length, 12);
  assert.equal(demo.payables.filter((payable) => payable.paid === 0).length, 2);
  assert.equal(demo.payables.filter((payable) => payable.paid === demo.expenses[payable.expenseIndex].actual).length, 3);
  assert.equal(demo.payables.flatMap((payable) => payable.paymentRequests || []).filter((item) => item.status === "pending").length, 2);
  assert.equal(demo.payables.flatMap((payable) => payable.paymentRequests || []).filter((item) => item.status === "rejected").length, 1);
  assert.equal(demo.expenses.filter((expense) => !demo.payables.some((payable) => demo.expenses[payable.expenseIndex] === expense)).length, 4);
});

test("Điểm chỉ cộng cho đơn đã hoàn thành và thanh toán đủ, trừ khoản hoàn đã thực hiện", async () => {
  const customer = await Customer.create({ email: "rewards@example.com", fullName: "Khách tích điểm" });
  const customerCookie = customerToken(customer);
  const completed = await Order.create({
    code: "REWARD-DONE-001",
    customerId: customer.id,
    fullName: "Khách tích điểm",
    phone: "0901234567",
    items: [],
    total: 1250000,
    paidAmount: 1100000,
    paymentMethod: "bank",
    paymentStatus: "paid",
    status: "done"
  });
  const Refund = require("../models/operations.model").Refund;
  await Refund.create({
    orderId: completed.id,
    amount: 100000,
    reason: "Hoàn một phần theo yêu cầu",
    status: "completed",
    completedAt: new Date(),
    reference: "REF-REWARD-001"
  });
  await Order.create({
    code: "REWARD-INITIAL-002",
    customerId: customer.id,
    fullName: "Khách tích điểm",
    phone: "0901234567",
    items: [],
    total: 9000000,
    paidAmount: 9000000,
    paymentMethod: "bank",
    paymentStatus: "paid",
    status: "initial"
  });
  await Order.create({
    code: "REWARD-UNPAID-003",
    customerId: customer.id,
    fullName: "Khách tích điểm",
    phone: "0901234567",
    items: [],
    total: 5000000,
    paymentStatus: "unpaid",
    status: "done"
  });

  const beforeRedeem = (await request(app).get("/api/v1/customer/me")
    .set("Cookie", customerCookie).expect(200)).body.data;
  assert.equal(beforeRedeem.balance.earned, 100);
  assert.equal(beforeRedeem.balance.spent, 0);
  assert.equal(beforeRedeem.rewardHistory.find(item => item.reference === completed.code).points, 100);

  const response = await request(app).post("/api/v1/customer/voucher")
    .set("Cookie", customerCookie).send({}).expect(200);
  assert.equal(response.body.data.percent, 5);
  assert.equal(response.body.data.maxDiscount, 500000);
  assert.equal(response.body.data.reservedOrderId, "");
  const afterRedeem = (await request(app).get("/api/v1/customer/me")
    .set("Cookie", customerCookie).expect(200)).body.data;
  assert.equal(afterRedeem.balance.spent, 100);
  assert.equal(afterRedeem.balance.available, 0);
  assert.equal(afterRedeem.rewardHistory.find(item => item.type === "redeemed").points, -100);
  await request(app).post("/api/v1/customer/voucher")
    .set("Cookie", customerCookie).send({}).expect(400);
});

test("Voucher được giữ khi chờ thanh toán, chỉ dùng sau khi thu tiền và được nhả khi đơn hủy", async () => {
  const customer = await Customer.create({ email: "voucher-lifecycle@example.com", fullName: "Khách voucher" });
  const customerCookie = token(customer);
  const voucher = await Voucher.create({
    code: "LOY-LIFECYCLE-001",
    customerId: customer.id,
    percent: 5,
    maxDiscount: 500000,
    expiresAt: new Date(Date.now() + 86400000)
  });
  const order = await Order.create({
    code: "VOUCHER-PAYMENT-001",
    customerId: customer.id,
    fullName: "Khách voucher",
    phone: "0901234567",
    items: [],
    total: 200000,
    paymentMethod: "vnpay",
    paymentStatus: "unpaid",
    status: "initial"
  });
  const loyalty = require("../helpers/loyalty.helper");
  await mongoose.connection.transaction(session => loyalty.use(voucher, order.id, session));
  let savedVoucher = await Voucher.findById(voucher.id);
  assert.equal(savedVoucher.reservedOrderId, order.id);
  assert.equal(savedVoucher.usedOrderId, "");
  await assert.rejects(
    () => loyalty.discount(voucher.code, customer, 200000),
    /giữ chỗ/
  );

  await Payment.create({
    reference: "VOUCHER-PAYMENT-REF-001",
    orderId: order.id,
    provider: "vnpay",
    amount: 200000
  });
  const payment = require("../helpers/payment.helper");
  const settled = await payment.settle(
    "vnpay", "VOUCHER-PAYMENT-REF-001", 200000, true, "TX-LOYALTY-001"
  );
  assert.equal(settled.code, "00");
  savedVoucher = await Voucher.findById(voucher.id);
  assert.equal(savedVoucher.reservedOrderId, "");
  assert.equal(savedVoucher.usedOrderId, order.id);
  await assert.rejects(
    () => loyalty.discount(voucher.code, customer, 200000),
    /đã được giữ/
  );

  const releasedVoucher = await Voucher.create({
    code: "LOY-LIFECYCLE-002",
    customerId: customer.id,
    percent: 5,
    maxDiscount: 500000,
    expiresAt: new Date(Date.now() + 86400000)
  });
  const cancelledOrder = await Order.create({
    code: "VOUCHER-CANCELLED-002",
    customerId: customer.id,
    fullName: "Khách voucher",
    phone: "0901234567",
    items: [],
    total: 200000,
    paymentMethod: "vnpay",
    paymentStatus: "unpaid",
    status: "cancel"
  });
  await mongoose.connection.transaction(session => loyalty.use(releasedVoucher, cancelledOrder.id, session));
  await mongoose.connection.transaction(session => loyalty.release(cancelledOrder.id, session));
  savedVoucher = await Voucher.findById(releasedVoucher.id);
  assert.equal(savedVoucher.reservedOrderId, "");
  assert.equal((await loyalty.discount(releasedVoucher.code, customer, 200000)).amount, 10000);
});


test("Đặt tour qua API giữ voucher, tính đúng giảm giá và chỉ quyết toán voucher một lần", async () => {
  const customer = await Customer.create({
    email: "voucher-api@example.com",
    fullName: "Khách đặt tour bằng voucher"
  });
  const customerCookie = customerToken(customer);
  const voucher = await Voucher.create({
    code: "LOY-API-BOOKING-001",
    customerId: customer.id,
    percent: 5,
    maxDiscount: 500000,
    expiresAt: new Date(Date.now() + 86400000)
  });

  const created = await request(app)
    .post("/api/v1/order/create")
    .set("Cookie", customerCookie)
    .send(payload({ couponCode: voucher.code }))
    .expect(200);
  const order = await Order.findOne({ code: created.body.orderCode });
  assert.ok(order);
  assert.equal(order.subTotal, 1000000);
  assert.equal(order.discount, 50000);
  assert.equal(order.total, 950000);

  let savedVoucher = await Voucher.findById(voucher.id);
  assert.equal(savedVoucher.reservedOrderId, order.id);
  assert.equal(savedVoucher.usedOrderId, "");

  await request(app)
    .post("/api/v1/order/create")
    .set("Cookie", customerCookie)
    .send(payload({ couponCode: voucher.code }))
    .expect(400);
  savedVoucher = await Voucher.findById(voucher.id);
  assert.equal(savedVoucher.reservedOrderId, order.id);

  const paymentRecord = await Payment.create({
    reference: "VOUCHER-API-PAYMENT-001",
    orderId: order.id,
    provider: "vnpay",
    amount: order.total
  });
  const settled = await payment.settle(
    "vnpay",
    paymentRecord.reference,
    order.total,
    true,
    "TX-VOUCHER-API-001"
  );
  assert.equal(settled.code, "00");
  savedVoucher = await Voucher.findById(voucher.id);
  assert.equal(savedVoucher.reservedOrderId, "");
  assert.equal(savedVoucher.usedOrderId, order.id);

  const duplicate = await payment.settle(
    "vnpay",
    paymentRecord.reference,
    order.total,
    true,
    "TX-VOUCHER-API-001"
  );
  assert.equal(duplicate.code, "02");
  savedVoucher = await Voucher.findById(voucher.id);
  assert.equal(savedVoucher.usedOrderId, order.id);
});

test("Admin cấu hình được chính sách điểm và voucher, bảo toàn điểm lịch sử và giới hạn quyền", async () => {
  const customer = await Customer.create({
    email: "loyalty-policy@example.com",
    fullName: "Khách chính sách",
    pointsSpent: 0
  });
  const customerCookie = customerToken(customer);
  const oldOrder = await Order.create({
    code: "LOYALTY-OLD-ORDER",
    customerId: customer.id,
    fullName: customer.fullName,
    phone: "0901234567",
    items: [],
    total: 100000,
    paidAmount: 100000,
    paymentMethod: "vnpay",
    paymentStatus: "paid",
    status: "done"
  });

  const configured = await admin("patch", "loyalty").send({
    active: true,
    pointsPerVnd: 20000,
    redemptionPoints: 10,
    voucherPercent: 12,
    voucherMaxDiscount: 250000,
    voucherValidityDays: 14
  }).expect(200);
  assert.equal(configured.body.data.policy.pointsPerVnd, 20000);
  assert.deepEqual(configured.body.data.policy.tiers.map(tier => tier.minSpend), [0, 10000000, 30000000, 70000000, 150000000]);
  assert.equal(configured.body.data.policy.tiers.flatMap(tier => tier.benefits).some(benefit => benefit.financial && benefit.active), false);
  const publicPolicy = await request(app).get("/api/v1/customer/reward-policy").expect(200);
  assert.equal(publicPolicy.body.data.pointsPerVnd, 20000);
  assert.equal(publicPolicy.body.data.tiers[2].multiplier, 1.5);
  assert.equal(publicPolicy.body.data.redemptionPoints, 10);
  assert.equal((await Order.findById(oldOrder.id)).rewardPointsPerVnd, 10000);

  await Order.create({
    code: "LOYALTY-NEW-ORDER",
    customerId: customer.id,
    fullName: customer.fullName,
    phone: "0901234567",
    items: [],
    total: 200000,
    paidAmount: 200000,
    rewardPointsPerVnd: 20000,
    paymentMethod: "vnpay",
    paymentStatus: "paid",
    status: "done"
  });
  const beforeRedeem = await request(app).get("/api/v1/customer/me")
    .set("Cookie", customerCookie).expect(200);
  assert.equal(beforeRedeem.body.data.balance.earned, 20);
  assert.equal(beforeRedeem.body.data.balance.available, 20);
  assert.equal(beforeRedeem.body.data.rewardPolicy.pointsPerVnd, 20000);
  assert.equal(beforeRedeem.body.data.rewardPolicy.voucherPercent, 12);

  const redeemed = await request(app).post("/api/v1/customer/voucher")
    .set("Cookie", customerCookie).send({}).expect(200);
  assert.equal(redeemed.body.data.pointsCost, 10);
  assert.equal(redeemed.body.data.percent, 12);
  assert.equal(redeemed.body.data.maxDiscount, 250000);
  assert.ok(redeemed.body.data.expiresAt);
  const afterRedeem = await request(app).get("/api/v1/customer/me")
    .set("Cookie", customerCookie).expect(200);
  assert.equal(afterRedeem.body.data.balance.available, 10);

  const pausedPolicy = {
    active: false,
    pointsPerVnd: 20000,
    redemptionPoints: 10,
    voucherPercent: 12,
    voucherMaxDiscount: 250000,
    voucherValidityDays: 14
  };
  await admin("patch", "loyalty").send(pausedPolicy).expect(200);
  const pausedOrder = await Order.create({
    code: "LOYALTY-PAUSED-ORDER",
    customerId: customer.id,
    fullName: customer.fullName,
    phone: "0901234567",
    items: [],
    total: 600000,
    paidAmount: 600000,
    paymentMethod: "vnpay",
    paymentStatus: "paid",
    status: "done"
  });
  const pausedBalance = await request(app).get("/api/v1/customer/me")
    .set("Cookie", customerCookie).expect(200);
  assert.equal(pausedBalance.body.data.balance.earned, 20);
  await admin("patch", "loyalty").send({ ...pausedPolicy, active: true }).expect(200);
  assert.equal((await Order.findById(pausedOrder.id)).rewardPointsPerVnd, 0);
  const resumedBalance = await request(app).get("/api/v1/customer/me")
    .set("Cookie", customerCookie).expect(200);
  assert.equal(resumedBalance.body.data.balance.earned, 20);

  await admin("patch", "loyalty").send({
    active: true,
    pointsPerVnd: 100,
    redemptionPoints: 10,
    voucherPercent: 12,
    voucherMaxDiscount: 250000,
    voucherValidityDays: 14
  }).expect(400);

  const viewerRole = await Role.create({ name: "Chỉ xem", permissions: [] });
  const viewer = await Account.create({
    fullName: "Viewer",
    email: "loyalty-viewer@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: viewerRole.id
  });
  const denied = await request(app).get("/api/v1/admin/business/loyalty")
    .set("Cookie", token(viewer)).expect(403);
  assert.equal(denied.body.code, "error");
  await request(app).patch("/api/v1/admin/business/loyalty")
    .set("Cookie", token(viewer)).send(pausedPolicy).expect(403);
});

test("Phân hạng khách theo chi tiêu sau hoàn, ghi lịch sử một lần và áp hệ số điểm đã chốt", async () => {
  const customer = await CustomerAccount.create({
    email: "loyalty-tier@example.com",
    fullName: "Khách phân hạng",
    phone: "0903333444"
  });
  const loyalty = require("../helpers/loyalty.helper");
  assert.equal(loyalty.tierForSpend(9999999).current.key, "member");
  assert.equal(loyalty.tierForSpend(10000000).current.key, "silver");
  assert.equal(loyalty.tierForSpend(30000000).current.key, "gold");
  assert.equal(loyalty.tierForSpend(70000000).current.key, "platinum");
  assert.equal(loyalty.tierForSpend(150000000).current.key, "diamond");

  const order = await Order.create({
    code: "LOYALTY-TIER-001",
    customerId: customer.id,
    fullName: customer.fullName,
    phone: customer.phone,
    items: [],
    total: 10000000,
    paidAmount: 10000000,
    paymentStatus: "paid",
    status: "done"
  });
  const snapshot = await loyalty.snapshotCompletedOrder(order);
  assert.equal(snapshot.tier, "silver");
  const savedOrder = await Order.findById(order.id);
  assert.equal(savedOrder.rewardMultiplier, 1.2);
  assert.equal(savedOrder.rewardPointsPerVnd, 10000 / 1.2);
  assert.equal((await loyalty.balance(customer)).earned, 1200);

  const silver = await loyalty.syncTier(customer.id, undefined, "test");
  assert.equal(silver.current.key, "silver");
  assert.equal(silver.next.key, "gold");
  assert.equal(silver.remaining, 20000000);
  assert.equal(silver.history.length, 1);
  await loyalty.snapshotCompletedOrder(savedOrder);
  assert.equal((await loyalty.balance(customer)).earned, 1200);
  assert.equal((await loyalty.syncTier(customer.id, undefined, "repeat")).history.length, 1);
  const Refund = require("../models/operations.model").Refund;
  await Refund.create({ orderId: order.id, amount: 2000000, reason: "Hoàn một phần", status: "completed" });
  const downgraded = await loyalty.syncTier(customer.id, undefined, "refund_completed");
  assert.equal(downgraded.current.key, "member");
  assert.equal(downgraded.spend, 8000000);
  assert.equal(downgraded.remaining, 2000000);
  assert.equal(downgraded.history.length, 2);
  assert.equal((await loyalty.balance(customer)).earned, 960);
  const repeated = await loyalty.syncTier(customer.id, undefined, "repeat");
  assert.equal(repeated.history.length, 2);

  const cancelledCustomer = await CustomerAccount.create({
    email: "loyalty-cancelled@example.com",
    fullName: "Khách hủy đơn",
    phone: "0903333555"
  });
  await Order.create({
    code: "LOYALTY-CANCELLED-001",
    customerId: cancelledCustomer.id,
    fullName: cancelledCustomer.fullName,
    phone: cancelledCustomer.phone,
    items: [],
    total: 30000000,
    paidAmount: 30000000,
    paymentStatus: "paid",
    status: "cancel"
  });
  const cancelledTier = await loyalty.syncTier(cancelledCustomer.id, undefined, "order_cancelled");
  assert.equal(cancelledTier.current.key, "member");
  assert.equal(cancelledTier.spend, 0);

  const concurrentCustomer = await CustomerAccount.create({
    email: "loyalty-concurrent@example.com",
    fullName: "Khách đồng thời",
    phone: "0903333666"
  });
  await Order.create({
    code: "LOYALTY-CONCURRENT-001",
    customerId: concurrentCustomer.id,
    fullName: concurrentCustomer.fullName,
    phone: concurrentCustomer.phone,
    items: [],
    total: 30000000,
    paidAmount: 30000000,
    paymentStatus: "paid",
    status: "done"
  });
  const concurrentResults = await Promise.all([
    loyalty.syncTier(concurrentCustomer.id, undefined, "concurrent_a"),
    loyalty.syncTier(concurrentCustomer.id, undefined, "concurrent_b")
  ]);
  const concurrentSaved = await CustomerAccount.findById(concurrentCustomer.id);
  assert.deepEqual(concurrentResults.map(result => result.current.key), ["gold", "gold"]);
  assert.equal(concurrentSaved.loyaltyTier, "gold");
  assert.equal(concurrentSaved.loyaltyTierVersion, 1);
  assert.equal(concurrentSaved.loyaltyTierHistory.length, 1);
  const customerProfile = await request(app)
    .get("/api/v1/customer/me")
    .set("Cookie", customerToken(concurrentCustomer))
    .expect(200);
  assert.equal(customerProfile.body.data.loyaltyTier.current.key, "gold");
  assert.equal(customerProfile.body.data.loyaltyTier.history.length, 1);
});

test("Admin cấu hình ngưỡng hạng tăng dần và quyền lợi tài chính mặc định tắt", async () => {
  const tiers = [
    { key: "member", name: "Member", minSpend: 0, multiplier: 1, benefits: [] },
    { key: "silver", name: "Silver", minSpend: 10000000, multiplier: 1.2, benefits: [] },
    { key: "gold", name: "Gold", minSpend: 30000000, multiplier: 1.5, benefits: [
      { key: "gold-credit", label: "Ưu đãi tài chính thử nghiệm", financial: true, active: false }
    ] },
    { key: "platinum", name: "Platinum", minSpend: 70000000, multiplier: 2, benefits: [] },
    { key: "diamond", name: "Diamond", minSpend: 150000000, multiplier: 2.5, benefits: [] }
  ];
  const configured = await admin("patch", "loyalty").send({
    active: true,
    pointsPerVnd: 10000,
    redemptionPoints: 100,
    voucherPercent: 5,
    voucherMaxDiscount: 500000,
    voucherValidityDays: 30,
    tiers
  }).expect(200);
  assert.equal(configured.body.data.policy.tiers[2].benefits[0].financial, true);
  assert.equal(configured.body.data.policy.tiers[2].benefits[0].active, false);

  const invalidTiers = tiers.map(tier => ({ ...tier }));
  invalidTiers[2] = { ...invalidTiers[2], minSpend: 9000000 };
  await admin("patch", "loyalty").send({
    active: true,
    pointsPerVnd: 10000,
    redemptionPoints: 100,
    voucherPercent: 5,
    voucherMaxDiscount: 500000,
    voucherValidityDays: 30,
    tiers: invalidTiers
  }).expect(400);
});

test("Lịch điều hành phân cấp đội trưởng và nhân viên theo tháng và chặn truy cập ngoài đội", async () => {
  const Assignment = require("../models/partner-assignment.model");
  const leaderRole = await Role.create({
    name: "Đội trưởng lịch",
    permissions: ["calendar-team-manage"]
  });
  const staffRole = await Role.create({
    name: "Nhân viên lịch",
    permissions: ["calendar-view"]
  });
  const leaderAccount = await Account.create({
    fullName: "Đội trưởng mô phỏng",
    email: "calendar-lead@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: leaderRole.id
  });
  const staffAccount = await Account.create({
    fullName: "Nhân viên mô phỏng",
    email: "calendar-staff@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: staffRole.id
  });
  const outsiderAccount = await Account.create({
    fullName: "Nhân viên ngoài đội",
    email: "calendar-outsider@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: staffRole.id
  });
  const leaderPartner = await Partner.create({
    type: "guide",
    name: "Hướng dẫn viên trưởng",
    accountId: leaderAccount.id,
    status: "active"
  });
  const staffPartner = await Partner.create({
    type: "guide",
    name: "Hướng dẫn viên đội",
    accountId: staffAccount.id,
    status: "active"
  });
  const outsiderPartner = await Partner.create({
    type: "guide",
    name: "Hướng dẫn viên khác",
    accountId: outsiderAccount.id,
    status: "active"
  });

  const createdTeam = await request(app)
    .post("/api/v1/admin/schedule/teams")
    .set("Cookie", cookie)
    .send({
      name: "Đội miền Bắc",
      leaderAccountId: leaderAccount.id,
      memberAccountIds: [staffAccount.id],
      status: "active"
    }).expect(200);
  const teamId = createdTeam.body.data.id;
  await request(app)
    .post("/api/v1/admin/schedule/teams")
    .set("Cookie", cookie)
    .send({
      name: "Đội trùng người",
      leaderAccountId: outsiderAccount.id,
      memberAccountIds: [staffAccount.id],
      status: "active"
    }).expect(400);

  const day = new Date("2026-12-30T10:00:00+07:00");
  await Assignment.create([
    {
      tourId: tour.id,
      partnerId: leaderPartner.id,
      service: "Điều phối trưởng",
      serviceDate: day,
      status: "confirmed"
    },
    {
      tourId: tour.id,
      partnerId: staffPartner.id,
      service: "Hướng dẫn đoàn",
      serviceDate: day,
      status: "pending",
      notes: "Ghi chú nội bộ của đội"
    },
    {
      tourId: tour.id,
      partnerId: outsiderPartner.id,
      service: "Đoàn ngoài đội",
      serviceDate: day,
      status: "confirmed"
    }
  ]);

  const managerCalendar = await request(app)
    .get("/api/v1/admin/schedule/calendar?month=2026-12")
    .set("Cookie", cookie)
    .expect(200);
  assert.equal(managerCalendar.body.data.scope, "all");
  assert.equal(managerCalendar.body.data.count, 3);

  const leaderCalendar = await request(app)
    .get("/api/v1/admin/schedule/calendar?month=2026-12")
    .set("Cookie", token(leaderAccount))
    .expect(200);
  assert.equal(leaderCalendar.body.data.scope, "team");
  assert.equal(leaderCalendar.body.data.count, 2);
  assert.equal(leaderCalendar.body.data.assignments.some(row => row.partnerId === outsiderPartner.id), false);

  const staffCalendar = await request(app)
    .get("/api/v1/admin/schedule/calendar?month=2026-12")
    .set("Cookie", token(staffAccount))
    .expect(200);
  assert.equal(staffCalendar.body.data.scope, "self");
  assert.equal(staffCalendar.body.data.count, 1);
  assert.equal(staffCalendar.body.data.assignments[0].partnerId, staffPartner.id);
  assert.equal(Object.hasOwn(staffCalendar.body.data.assignments[0], "notes"), false);

  await request(app)
    .get("/api/v1/admin/schedule/calendar?month=2026-13")
    .set("Cookie", token(staffAccount))
    .expect(400);
  await request(app)
    .get("/api/v1/admin/schedule/calendar?month=2026-12")
    .expect(401);

  const createdAssignment = await request(app)
    .post("/api/v1/admin/schedule/assignments")
    .set("Cookie", token(leaderAccount))
    .send({
      tourId: tour.id,
      partnerId: staffPartner.id,
      service: "Đội trưởng phân công",
      serviceDate: "2026-12-31",
      status: "pending",
      notes: ""
    }).expect(200);
  assert.ok(createdAssignment.body.data.id);

  await request(app)
    .post("/api/v1/admin/schedule/assignments")
    .set("Cookie", token(leaderAccount))
    .send({
      tourId: tour.id,
      partnerId: outsiderPartner.id,
      service: "Không thuộc đội",
      serviceDate: "2026-12-31",
      status: "pending",
      notes: ""
    }).expect(403);
  await request(app)
    .post("/api/v1/admin/schedule/assignments")
    .set("Cookie", token(staffAccount))
    .send({
      tourId: tour.id,
      partnerId: staffPartner.id,
      service: "Nhân viên tự phân công",
      serviceDate: "2026-12-31",
      status: "pending",
      notes: ""
    }).expect(403);
  const duplicate = await request(app)
    .post("/api/v1/admin/schedule/assignments")
    .set("Cookie", token(leaderAccount))
    .send({
      tourId: tour.id, partnerId: staffPartner.id,
      service: "Trùng lịch", serviceDate: "2026-12-31", status: "pending", notes: ""
    }).expect(409);
  assert.match(duplicate.body.message, /đã có phân công khác/);

  const staffNotifications = await request(app)
    .get("/api/v1/admin/schedule/notifications")
    .set("Cookie", token(staffAccount)).expect(200);
  const notice = staffNotifications.body.data.notifications.find(item => item.assignmentId === createdAssignment.body.data.id);
  assert.ok(notice);
  await request(app)
    .patch("/api/v1/admin/schedule/notifications/" + notice.id + "/read")
    .set("Cookie", token(staffAccount)).expect(200);

  await request(app)
    .patch("/api/v1/admin/schedule/assignments/" + createdAssignment.body.data.id + "/response")
    .set("Cookie", token(staffAccount)).send({ status: "accepted" }).expect(200);
  await request(app)
    .patch("/api/v1/admin/schedule/assignments/" + createdAssignment.body.data.id + "/response")
    .set("Cookie", token(staffAccount)).send({ status: "in_progress" }).expect(200);
  await request(app)
    .patch("/api/v1/admin/schedule/assignments/" + createdAssignment.body.data.id + "/response")
    .set("Cookie", token(staffAccount)).send({ status: "completed" }).expect(200);
  await request(app)
    .patch("/api/v1/admin/schedule/assignments/" + createdAssignment.body.data.id + "/response")
    .set("Cookie", token(staffAccount)).send({ status: "accepted" }).expect(409);

  const leaderReport = await request(app)
    .get("/api/v1/admin/schedule/reports?month=2026-12")
    .set("Cookie", token(leaderAccount)).expect(200);
  assert.equal(leaderReport.body.data.teamName, "Đội miền Bắc");
  assert.ok(leaderReport.body.data.employees.some(item => item.accountId === staffAccount.id && item.completed === 1));
  await request(app)
    .get("/api/v1/admin/schedule/reports?month=2026-12")
    .set("Cookie", token(staffAccount)).expect(403);

  assert.equal(teamId.length > 0, true);
});

test("Vòng đời tài khoản trong đội: giữ membership nhất quán và bảo toàn lịch sử phân công", async () => {
  const Team = require("../models/operation-team.model");
  const leaderRole = await Role.create({
    name: "Đội trưởng vòng đời",
    permissions: ["calendar-team-manage"]
  });
  const staffRole = await Role.create({
    name: "Nhân viên vòng đời",
    permissions: ["calendar-view"]
  });
  const leaderAccount = await Account.create({
    fullName: "Đội trưởng vòng đời",
    email: "lifecycle-leader@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: leaderRole.id
  });
  const staffAccount = await Account.create({
    fullName: "Nhân viên vòng đời",
    email: "lifecycle-staff@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: staffRole.id
  });
  const team = await Team.create({
    name: "Đội vòng đời tài khoản",
    leaderAccountId: leaderAccount.id,
    memberAccountIds: [staffAccount.id],
    status: "active",
    createdBy: account.id
  });

  const suspend = await request(app)
    .patch(`/api/v1/admin/setting/account-admin/edit/${staffAccount.id}`)
    .set("Cookie", cookie)
    .send({
      fullName: staffAccount.fullName,
      email: staffAccount.email,
      phone: "",
      role: staffRole.id,
      positionCompany: "",
      status: "inactive",
      password: ""
    });
  assert.equal(suspend.status, 409);
  assert.match(suspend.body.message, /đội .*hoạt động/i);
  assert.equal((await Account.findById(staffAccount.id)).status, "active");
  assert.equal((await Team.findById(team.id)).memberAccountIds.includes(staffAccount.id), true);

  const removePermission = await request(app)
    .patch(`/api/v1/admin/setting/role/edit/${staffRole.id}`)
    .set("Cookie", cookie)
    .send({ name: staffRole.name, description: "", permissions: [] });
  assert.equal(removePermission.status, 409);
  assert.match(removePermission.body.message, /thành viên.*đội hoạt động/i);
  assert.deepEqual((await Role.findById(staffRole.id)).permissions, ["calendar-view"]);

  const removeAccount = await request(app)
    .patch(`/api/v1/admin/setting/account-admin/delete/${staffAccount.id}`)
    .set("Cookie", cookie)
    .send({});
  assert.equal(removeAccount.status, 409);
  assert.match(removeAccount.body.message, /đội .*hoạt động/i);
  assert.equal((await Account.findById(staffAccount.id)).deleted, false);

  const changeLeaderRole = await request(app)
    .patch(`/api/v1/admin/setting/account-admin/edit/${leaderAccount.id}`)
    .set("Cookie", cookie)
    .send({
      fullName: leaderAccount.fullName,
      email: leaderAccount.email,
      phone: "",
      role: staffRole.id,
      positionCompany: "",
      status: "active",
      password: ""
    });
  assert.equal(changeLeaderRole.status, 409);
  assert.match(changeLeaderRole.body.message, /đội trưởng/i);

  const removeLeaderPermission = await request(app)
    .patch(`/api/v1/admin/setting/role/edit/${leaderRole.id}`)
    .set("Cookie", cookie)
    .send({ name: leaderRole.name, description: "", permissions: [] });
  assert.equal(removeLeaderPermission.status, 409);
  assert.match(removeLeaderPermission.body.message, /đội trưởng/i);
  assert.deepEqual((await Role.findById(leaderRole.id)).permissions, ["calendar-team-manage"]);

  const Assignment = require("../models/partner-assignment.model");
  const history = await Assignment.create({
    tourId: tour.id,
    accountId: staffAccount.id,
    service: "Lịch sử trước khi điều chuyển",
    serviceDate: new Date("2026-12-28T00:00:00.000Z"),
    status: "confirmed",
    notes: "Lưu lại lịch sử điều hành"
  });

  await request(app)
    .patch(`/api/v1/admin/schedule/teams/${team.id}`)
    .set("Cookie", cookie)
    .send({
      name: team.name,
      leaderAccountId: leaderAccount.id,
      memberAccountIds: [],
      status: "active"
    }).expect(200);

  await request(app)
    .patch(`/api/v1/admin/setting/role/edit/${staffRole.id}`)
    .set("Cookie", cookie)
    .send({ name: staffRole.name, description: "", permissions: [] })
    .expect(200);

  const suspendAfterRemoval = await request(app)
    .patch(`/api/v1/admin/setting/account-admin/edit/${staffAccount.id}`)
    .set("Cookie", cookie)
    .send({
      fullName: staffAccount.fullName,
      email: staffAccount.email,
      phone: "",
      role: staffRole.id,
      positionCompany: "",
      status: "inactive",
      password: ""
    });
  assert.equal(suspendAfterRemoval.status, 200);
  assert.equal((await Account.findById(staffAccount.id)).status, "inactive");

  await request(app)
    .get("/api/v1/admin/schedule/calendar?month=2026-12")
    .set("Cookie", token(staffAccount))
    .expect(401);

  const managerHistory = await request(app)
    .get("/api/v1/admin/schedule/calendar?month=2026-12")
    .set("Cookie", cookie)
    .expect(200);
  assert.equal(managerHistory.body.data.assignments.some(row => row.id === String(history.id)), true);

  await request(app)
    .post("/api/v1/admin/schedule/assignments")
    .set("Cookie", cookie)
    .send({
      tourId: tour.id,
      accountId: staffAccount.id,
      partnerId: "",
      service: "Không giao cho nhân viên đã dừng",
      serviceDate: "2026-12-29",
      status: "pending",
      notes: ""
    }).expect(400);

  await request(app)
    .patch(`/api/v1/admin/setting/account-admin/delete/${staffAccount.id}`)
    .set("Cookie", cookie)
    .send({})
    .expect(200);
  assert.ok(await Assignment.exists({ _id: history.id }));
  const historyAfterDelete = await request(app)
    .get("/api/v1/admin/schedule/calendar?month=2026-12")
    .set("Cookie", cookie)
    .expect(200);
  assert.equal(historyAfterDelete.body.data.assignments.some(row => row.id === String(history.id)), true);

  const legacyAccount = await Account.create({
    fullName: "Nhân viên legacy bị dừng",
    email: "lifecycle-legacy@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "inactive",
    role: staffRole.id
  });
  await Team.create({
    name: "Đội có membership cũ",
    leaderAccountId: leaderAccount.id,
    memberAccountIds: [legacyAccount.id],
    status: "active",
    createdBy: account.id
  });
  const reactivateLegacy = await request(app)
    .patch(`/api/v1/admin/setting/account-admin/edit/${legacyAccount.id}`)
    .set("Cookie", cookie)
    .send({
      fullName: legacyAccount.fullName,
      email: legacyAccount.email,
      phone: "",
      role: staffRole.id,
      positionCompany: "",
      status: "active",
      password: ""
    });
  assert.equal(reactivateLegacy.status, 409);
  assert.match(reactivateLegacy.body.message, /thành viên/i);
  assert.equal((await Account.findById(legacyAccount.id)).status, "inactive");

  const changeLegacyRole = await request(app)
    .patch(`/api/v1/admin/setting/role/edit/${staffRole.id}`)
    .set("Cookie", cookie)
    .send({ name: staffRole.name, description: "", permissions: ["user-view"] });
  assert.equal(changeLegacyRole.status, 409);
  assert.match(changeLegacyRole.body.message, /thành viên/i);
  assert.deepEqual((await Role.findById(staffRole.id)).permissions, []);
});

test("Dashboard tổng hợp KPI nghiệp vụ thật và ẩn số liệu ngoài quyền được cấp", async () => {
  const ReviewCareCase = require("../models/review-care-case.model");
  const Waitlist = require("../models/tour-waitlist.model");
  const GuideFeedback = require("../models/guide-feedback.model");
  const CustomerProfile = require("../models/operations.model").Customer;
  const overdueAt = new Date(Date.now() - 60 * 60 * 1000);
  const futureAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await Complaint.create({
    customerId: "dashboard-customer-complaint-1",
    orderId: "dashboard-order-complaint-1",
    subject: "Khiếu nại quá hạn khẩn cấp",
    content: "Dữ liệu kiểm thử dashboard.",
    status: "pending",
    priority: "urgent",
    dueAt: overdueAt
  });
  await Complaint.create({
    customerId: "dashboard-customer-complaint-2",
    orderId: "dashboard-order-complaint-2",
    subject: "Khiếu nại đang xử lý",
    content: "Dữ liệu kiểm thử dashboard.",
    status: "processing",
    priority: "normal",
    dueAt: futureAt
  });
  await Complaint.create({
    customerId: "dashboard-customer-complaint-demo",
    orderId: "dashboard-order-complaint-demo",
    subject: "Khiếu nại mẫu",
    content: "Không tính vào KPI.",
    status: "pending",
    priority: "urgent",
    dueAt: overdueAt,
    isDemo: true
  });

  await ReviewCareCase.create({
    reviewId: new mongoose.Types.ObjectId(),
    orderId: "dashboard-order-review-1",
    customerId: "dashboard-customer-review-1",
    customerName: "Khách đánh giá 1",
    targetTitle: "Tour kiểm thử",
    triggerRating: 1,
    reviewRating: 1,
    reviewContent: "Đánh giá cần được chăm sóc.",
    status: "new",
    dueAt: overdueAt
  });
  await ReviewCareCase.create({
    reviewId: new mongoose.Types.ObjectId(),
    orderId: "dashboard-order-review-2",
    customerId: "dashboard-customer-review-2",
    customerName: "Khách đánh giá 2",
    targetTitle: "Tour kiểm thử",
    triggerRating: 2,
    reviewRating: 2,
    reviewContent: "Đánh giá đang được xử lý.",
    status: "in_progress",
    dueAt: futureAt
  });
  await ReviewCareCase.create({
    reviewId: new mongoose.Types.ObjectId(),
    orderId: "dashboard-order-review-demo",
    customerId: "dashboard-customer-review-demo",
    customerName: "Khách mẫu",
    targetTitle: "Tour mẫu",
    triggerRating: 1,
    reviewRating: 1,
    reviewContent: "Không tính vào KPI.",
    status: "new",
    dueAt: overdueAt,
    isDemo: true
  });

  await Waitlist.create({
    customerId: "dashboard-waitlist-1",
    tourId: tour.id,
    tourNameSnapshot: tour.name,
    customerNameSnapshot: "Khách đang chờ",
    customerEmailSnapshot: "dashboard-waiting@example.com",
    partySize: 2,
    status: "waiting"
  });
  await Waitlist.create({
    customerId: "dashboard-waitlist-2",
    tourId: tour.id,
    tourNameSnapshot: tour.name,
    customerNameSnapshot: "Khách đã liên hệ",
    customerEmailSnapshot: "dashboard-contacted@example.com",
    partySize: 3,
    status: "contacted"
  });
  await Waitlist.create({
    customerId: "dashboard-waitlist-demo",
    tourId: tour.id,
    tourNameSnapshot: tour.name,
    customerNameSnapshot: "Khách mẫu",
    customerEmailSnapshot: "dashboard-demo@example.com",
    partySize: 2,
    status: "waiting",
    isDemo: true
  });

  await CustomerProfile.create({
    phone: "0900000101",
    name: "Khách có lịch gọi đến hạn",
    pipelineStage: "qualified",
    followUpStatus: "pending",
    followUpAt: overdueAt
  });
  await CustomerProfile.create({
    phone: "0900000102",
    name: "Khách tiềm năng",
    pipelineStage: "lead",
    followUpStatus: "pending",
    followUpAt: futureAt
  });
  await CustomerProfile.create({
    phone: "0900000103",
    name: "Khách mẫu CRM",
    pipelineStage: "lead",
    followUpStatus: "pending",
    followUpAt: overdueAt,
    isDemo: true
  });

  await GuideFeedback.create({
    customerId: "dashboard-guide-customer-1",
    customerNameSnapshot: "Khách hướng dẫn 1",
    orderId: new mongoose.Types.ObjectId(),
    guidePartnerId: "dashboard-guide-1",
    guideNameSnapshot: "Hướng dẫn viên kiểm thử",
    tourId: tour.id,
    tourNameSnapshot: tour.name,
    rating: 2,
    punctuality: 2,
    communication: 2,
    professionalism: 2,
    safety: 2,
    content: "Đánh giá thật cần cải thiện.",
    status: "published"
  });
  await GuideFeedback.create({
    customerId: "dashboard-guide-customer-2",
    customerNameSnapshot: "Khách hướng dẫn 2",
    orderId: new mongoose.Types.ObjectId(),
    guidePartnerId: "dashboard-guide-1",
    guideNameSnapshot: "Hướng dẫn viên kiểm thử",
    tourId: tour.id,
    tourNameSnapshot: tour.name,
    rating: 4,
    punctuality: 4,
    communication: 4,
    professionalism: 4,
    safety: 4,
    content: "Đánh giá thật tốt.",
    status: "published"
  });
  await GuideFeedback.create({
    customerId: "dashboard-guide-customer-demo",
    customerNameSnapshot: "Khách mẫu",
    orderId: new mongoose.Types.ObjectId(),
    guidePartnerId: "dashboard-guide-1",
    guideNameSnapshot: "Hướng dẫn viên mẫu",
    tourId: tour.id,
    tourNameSnapshot: tour.name,
    rating: 1,
    punctuality: 1,
    communication: 1,
    professionalism: 1,
    safety: 1,
    content: "Không tính vào KPI.",
    status: "published",
    isDemo: true
  });

  await Order.create({
    code: "DASHBOARD-CUSTOMER-NEW",
    fullName: "Khách dashboard mới",
    phone: "0900000199",
    customerId: "dashboard-customer-new",
    paymentStatus: "paid",
    paidAt: new Date(),
    paidAmount: 1000000,
    status: "done",
    items: [{
      tourId: tour.id,
      locationFrom: city.id,
      quantityAdult: 1,
      quantityChildren: 0,
      quantityBaby: 0,
      departureDate: tour.departureDate,
      name: tour.name
    }],
    subTotal: 1000000,
    total: 1000000
  });
  await Tour.updateOne({ _id: tour.id }, { $set: { stockAdult: 1 } });
  await require("../models/sales-quote.model").create({
    leadId: new mongoose.Types.ObjectId().toString(),
    phone: "0900000199",
    customerName: "Khách dashboard mới",
    tourId: tour.id,
    tourName: tour.name,
    departureDate: tour.departureDate,
    locationFrom: city.id,
    guests: 1,
    unitPrice: 1000000,
    total: 1000000,
    validUntil: new Date(Date.now() + 86400000),
    status: "converted",
    createdBy: account.id
  });
  await require("../models/departure-operations.model").create({
    departureId: new mongoose.Types.ObjectId(),
    status: "closed",
    settlement: {
      status: "confirmed",
      confirmedBy: account.id,
      confirmedAt: new Date(),
      revenue: 1000000,
      actualExpenses: 700000,
      profit: 300000
    }
  });

  const dashboardData = (await request(app)
    .get("/api/v1/admin/dashboard")
    .set("Cookie", cookie)
    .expect(200)).body.data;
  const dashboard = dashboardData.workflowSummary;
  assert.deepEqual(dashboard.complaints, { open: 2, overdue: 1, urgent: 1 });
  assert.deepEqual(dashboard.reviewCare, { open: 2, overdue: 1 });
  assert.deepEqual(dashboard.crm, {
    followUpsDue: 1,
    pipeline: { lead: 1, qualified: 1 }
  });
  assert.deepEqual(dashboard.waitlist, { waiting: 1, offered: 0, contacted: 1 });
  assert.equal(dashboard.guideFeedback.total, 2);
  assert.equal(dashboard.guideFeedback.averageRating, 3);
  assert.equal(dashboard.guideFeedback.lowRating, 1);
  assert.equal(dashboardData.executiveSummary.settledFinance.profit, 300000);
  assert.equal(dashboardData.executiveSummary.tourFill.soldPassengers, 1);
  assert.equal(dashboardData.executiveSummary.tourFill.capacity, 6);
  assert.equal(dashboardData.executiveSummary.tourFill.rate, 16.67);
  assert.equal(dashboardData.executiveSummary.topTours[0].passengers, 1);
  assert.deepEqual(dashboardData.executiveSummary.customers, {
    newCustomers30Days: 1,
    returningCustomers30Days: 0
  });
  assert.equal(dashboardData.executiveSummary.salesStaff[0].converted, 1);
  assert.equal(dashboardData.executiveSummary.upcomingDepartures[0].tourName, tour.name);
  assert.ok(dashboardData.executiveSummary.actions.length >= 3);
  const dashboardExport = await request(app).get("/api/v1/admin/dashboard/export")
    .set("Cookie", cookie).buffer(true).parse(binaryParser).expect(200);
  assert.match(dashboardExport.headers["content-type"], /spreadsheetml/);
  assert.equal(dashboardExport.body.subarray(0, 2).toString(), "PK");

  const operationsRole = await Role.create({
    name: "Dashboard operations viewer",
    permissions: ["dashboard-view", "operations-manage"]
  });
  const operationsViewer = await Account.create({
    fullName: "Người xem nghiệp vụ vận hành",
    email: "dashboard-operations@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: operationsRole.id
  });
  const operationsSummary = (await request(app)
    .get("/api/v1/admin/dashboard")
    .set("Cookie", token(operationsViewer))
    .expect(200)).body.data.workflowSummary;
  assert.equal(operationsSummary.complaints.open, 2);
  assert.equal(operationsSummary.crm.followUpsDue, 1);
  assert.equal(operationsSummary.guideFeedback.total, 2);
  assert.deepEqual(operationsSummary.waitlist, { waiting: 0, offered: 0, contacted: 0 });

  const dashboardOnlyRole = await Role.create({
    name: "Dashboard viewer",
    permissions: ["dashboard-view"]
  });
  const dashboardViewer = await Account.create({
    fullName: "Chỉ xem tổng quan",
    email: "dashboard-viewer@example.com",
    password: await bcrypt.hash(testCredential, 4),
    status: "active",
    role: dashboardOnlyRole.id
  });
  const restrictedData = (await request(app)
    .get("/api/v1/admin/dashboard")
    .set("Cookie", token(dashboardViewer))
    .expect(200)).body.data;
  const restrictedSummary = restrictedData.workflowSummary;
  assert.deepEqual(restrictedSummary.complaints, { open: 0, overdue: 0, urgent: 0 });
  assert.deepEqual(restrictedSummary.reviewCare, { open: 0, overdue: 0 });
  assert.deepEqual(restrictedSummary.crm, { followUpsDue: 0, pipeline: {} });
  assert.deepEqual(restrictedSummary.waitlist, { waiting: 0, offered: 0, contacted: 0 });
  assert.deepEqual(restrictedSummary.guideFeedback, { total: 0, averageRating: 0, lowRating: 0 });
  assert.equal(restrictedData.executiveSummary.settledFinance, null);
  assert.equal(restrictedData.executiveSummary.tourFill, null);
  assert.equal(restrictedData.executiveSummary.customers, null);
  assert.deepEqual(restrictedData.executiveSummary.salesStaff, []);
  assert.deepEqual(restrictedData.executiveSummary.actions, []);
});
