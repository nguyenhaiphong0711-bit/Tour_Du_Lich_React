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
const app = require("../src/app").createApp();
const Tour = require("../models/tour.model");
const Category = require("../models/category.model");
const City = require("../models/city.model");
const Order = require("../models/order.model");
const Payment = require("../models/payment.model");
const Account = require("../models/account-admin.model");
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
    password: await bcrypt.hash("Admin123!", 4),
    status: "active",
    role: role.id,
  });
  cookie = token(account);
});


const Customer = require("../models/customer-account.model");
const auth = require("../helpers/customer-auth.helper");
const Request = require("../models/travel-request.model");
const Ticket = require("../models/travel-ticket.model");
const Notice = require("../models/customer-notice.model");
const Departure = require("../models/departure.model");
const Partner = require("../models/partner.model");
const Assignment = require("../models/partner-assignment.model");
const Refund = require("../models/operations.model").Refund;
const makeCustomer = async () => {
  const customer = await Customer.create({ email: "guest@example.com", fullName: "Khách thử", phone: "0901234567" });
  return { customer, cookie: "customer_token=" + auth.sign(customer) };
};
const makeOrder = async customer => booking.create(payload({ paymentMethod: "money", paymentPlan: "deposit" }), {
  customerId: customer.id, customerEmail: customer.email
});
const client = (method, path, cookie) => request(app)[method]("/api/v1/travel/" + path).set("Cookie", cookie);
const adminTravel = (method, path) => request(app)[method]("/api/v1/admin/travel/" + path).set("Cookie", cookie);

test("Khách chỉ xem được hồ sơ hoàn tiền thuộc đơn của mình", async () => {
  const owner = await makeCustomer();
  const other = await Customer.create({ email: "other-refund@example.com", fullName: "Khách khác", phone: "0909999999" });
  const order = await makeOrder(owner.customer);
  await Order.updateOne({ _id: order.id }, { status: "cancel", paidAmount: 300000 });
  await Refund.create({ orderId: order.id, amount: 300000, reason: "Hủy tour", status: "approved", note: "Đang xử lý" });
  const own = await client("get", "refunds", owner.cookie).expect(200);
  assert.equal(own.body.data.length, 1);
  assert.equal(own.body.data[0].orderCode, order.code);
  assert.equal(own.body.data[0].status, "approved");
  assert.equal(own.body.data[0].note, "Đang xử lý");
  const otherCookie = "customer_token=" + auth.sign(other);
  const hidden = await client("get", "refunds", otherCookie).expect(200);
  assert.deepEqual(hidden.body.data, []);
});

test("Yêu cầu cần đăng nhập và kiểm tra quyền sở hữu", async () => {
  const first = await makeCustomer();
  const order = await makeOrder(first.customer);
  const other = await Customer.create({ email: "other@example.com" });
  const otherCookie = "customer_token=" + auth.sign(other);
  await request(app).get("/api/v1/travel/requests").expect(401);
  await client("post", "requests", otherCookie).send({ kind: "cancel", orderId: order.id, reason: "Đổi kế hoạch" }).expect(404);
  await client("post", "requests", first.cookie).send({ kind: "cancel", reason: "Đổi kế hoạch" }).expect(400);
  const result = await client("post", "requests", first.cookie).send({ kind: "cancel", orderId: order.id, reason: "Đổi kế hoạch" }).expect(200);
  await client("post", "requests", first.cookie).send({ kind: "cancel", orderId: order.id, reason: "Đổi kế hoạch" }).expect(409);
  await adminTravel("post", result.body.data.id + "/decision").send({ action: "approve" }).expect(200);
  assert.equal((await Order.findById(order.id)).status, "cancel");
  assert.ok(await Notice.exists({ customerId: first.customer.id }));
});

test("Lịch sử thanh toán chỉ lộ giao dịch của khách sở hữu và ghi nhận đơn thanh toán đủ", async () => {
  const owner = await makeCustomer();
  const other = await Customer.create({ email: "payment-other@example.com", fullName: "Khách khác" });
  const order = await booking.create(payload({
    paymentMethod: "bank",
    paymentPlan: "full"
  }), {
    customerId: owner.customer.id,
    customerEmail: owner.customer.email
  });
  await adminTravel("post", "installments/" + order.id)
    .send({ amount: order.total - 1, reference: "PAYFULL1" })
    .expect(400);
  assert.equal(await Payment.countDocuments({ orderId: order.id }), 0);
  await adminTravel("post", "installments/" + order.id)
    .send({ amount: order.total, reference: "PAYFULL2" })
    .expect(200);
  const history = await request(app).get("/api/v1/customer/payments")
    .set("Cookie", owner.cookie)
    .expect(200);
  assert.equal(history.body.data.length, 1);
  assert.equal(history.body.data[0].orderCode, order.code);
  assert.equal(history.body.data[0].amount, order.total);
  assert.equal(history.body.data[0].status, "paid");
  assert.equal(history.body.data[0].paidAmount, order.total);
  assert.equal(history.body.data[0].orderPaymentStatus, "paid");
  const hidden = await request(app).get("/api/v1/customer/payments")
    .set("Cookie", "customer_token=" + auth.sign(other))
    .expect(200);
  assert.deepEqual(hidden.body.data, []);
  await request(app).get("/api/v1/customer/payments").expect(401);
});

test("Biên nhận PDF chỉ tải được bởi chủ giao dịch đã thanh toán", async () => {
  const owner = await makeCustomer();
  const otherCustomer = await Customer.create({ email: "other-receipt@example.com", fullName: "Khách khác" });
  const other = { cookie: "customer_token=" + auth.sign(otherCustomer) };
  const order = await makeOrder(owner.customer);
  await Payment.create({ reference: "RECEIPT-TEST-1", orderId: order.id, provider: "manual", amount: order.total, status: "paid", paidAt: new Date() });
  const own = await request(app).get("/api/v1/customer/payments/" + (await Payment.findOne()).id + "/receipt.pdf")
    .set("Cookie", owner.cookie).buffer(true).parse((res, callback) => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => callback(null, Buffer.concat(chunks)));
    }).expect(200).expect("Content-Type", /application\/pdf/);
  assert.equal(own.body.subarray(0, 4).toString(), "%PDF");
  await request(app).get("/api/v1/customer/payments/" + (await Payment.findOne()).id + "/receipt.pdf")
    .set("Cookie", other.cookie).expect(404);
});

test("QR vé mở được thông tin tour và không lộ dữ liệu liên hệ khách", async () => {
  const { customer } = await makeCustomer();
  const order = await makeOrder(customer);
  await Order.updateOne({ _id: order.id }, { paymentStatus: "paid", paidAmount: order.total });
  const ticket = await Ticket.create({ orderId: order.id, itemIndex: 0, token: "a".repeat(48) });
  const result = await request(app).get("/api/v1/travel/tickets/scan/" + ticket.token).expect(200);
  assert.equal(result.body.data.orderCode, order.code);
  assert.equal(result.body.data.tourName, order.items[0].name);
  assert.equal("email" in result.body.data, false);
  assert.equal("phone" in result.body.data, false);
});

test("Cọc được ghi nhận từng phần và chỉ cấp vé khi thanh toán đủ", async () => {
  const { customer, cookie: customerCookie } = await makeCustomer();
  const order = await makeOrder(customer);
  await client("get", "tickets/" + order.id + "/0", customerCookie).expect(400);
  await adminTravel("post", "installments/" + order.id).send({ amount: 300000, reference: "FIRST001" }).expect(200);
  let saved = await Order.findById(order.id);
  assert.equal(saved.paidAmount, 300000);
  assert.equal(saved.paymentStatus, "unpaid");
  await adminTravel("post", "installments/" + order.id).send({ amount: 300000, reference: "FIRST001" }).expect(200);
  await adminTravel("post", "installments/" + order.id).send({ amount: 800000, reference: "OVER001" }).expect(400);
  await adminTravel("post", "installments/" + order.id).send({ amount: 700000, reference: "LAST001" }).expect(200);
  saved = await Order.findById(order.id);
  assert.equal(saved.paymentStatus, "paid");
  const pdf = await client("get", "tickets/" + order.id + "/0", customerCookie).expect(200).expect("Content-Type", /pdf/);
  assert.ok(pdf.body.length > 1000);
  assert.ok(await Ticket.exists({ orderId: order.id }));
});

test("Báo giá chỉ được khách sở hữu chấp nhận một lần", async () => {
  const { cookie: customerCookie } = await makeCustomer();
  const result = await client("post", "requests", customerCookie).send({ kind: "quote", guests: 1, reason: "Muốn đi riêng" }).expect(200);
  const id = result.body.data.id;
  await adminTravel("post", id + "/decision").send({ action: "quote", amount: 850000 }).expect(409);
  await adminTravel("post", id + "/decision").send({ action: "quote", tourId: tour.id, amount: 850000, itinerary: "Ngày 1: tham quan riêng" }).expect(200);
  await client("post", "requests/" + id + "/accept", customerCookie).expect(200);
  await client("post", "requests/" + id + "/accept", customerCookie).expect(409);
  const quote = await Request.findById(id);
  const order = await Order.findById(quote.resultOrderId);
  assert.equal(order.total, 850000);
  assert.equal(order.customItinerary, "Ngày 1: tham quan riêng");
});

test("Hướng dẫn viên chỉ check-in đoàn được giao và không check-in hai lần", async () => {
  const { customer, cookie: customerCookie } = await makeCustomer();
  const order = await makeOrder(customer);
  await adminTravel("post", "installments/" + order.id).send({ amount: 1000000, reference: "FULL001" }).expect(200);
  await client("get", "tickets/" + order.id + "/0", customerCookie).expect(200);
  const ticket = await Ticket.findOne({ orderId: order.id });
  const partner = await Partner.create({ type: "guide", name: "Hướng dẫn", accountId: account.id });
  await Assignment.create({ tourId: tour.id, partnerId: partner.id, service: "Dẫn đoàn", serviceDate: order.items[0].departureDate, status: "confirmed" });
  const check = () => request(app).post("/api/v1/admin/guide/check-in").set("Cookie", cookie).send({ token: ticket.token });
  await check().expect(200);
  await check().expect(409);
});

test("Thông báo chỉ đọc bởi chủ sở hữu", async () => {
  const { customer, cookie: customerCookie } = await makeCustomer();
  await makeOrder(customer);
  const notice = await Notice.findOne({ customerId: customer.id });
  const other = await Customer.create({ email: "other@example.com" });
  await client("patch", "notices/" + notice.id, "customer_token=" + auth.sign(other)).expect(404);
  await client("patch", "notices/" + notice.id, customerCookie).expect(200);
  assert.ok((await Notice.findById(notice.id)).readAt);
});

test("Đổi lịch trả tồn cũ, trừ tồn mới và vô hiệu mã vé cũ", async () => {
  const { customer, cookie: customerCookie } = await makeCustomer();
  await Tour.updateOne({ _id: tour.id }, { managedDepartures: true });
  const values = {
    tourId: tour.id, priceNewAdult: 1000000, priceNewChildren: 500000,
    priceNewBaby: 0, stockAdult: 5, stockChildren: 5, stockBaby: 5
  };
  const first = await Departure.create({ ...values, departureDate: new Date(Date.now() + 10 * 86400000) });
  const next = await Departure.create({ ...values, departureDate: new Date(Date.now() + 20 * 86400000) });
  const body = payload({ paymentMethod: "money" });
  body.items[0].departureId = first.id;
  const order = await booking.create(body, { customerId: customer.id, customerEmail: customer.email });
  await Order.updateOne({ _id: order.id }, { paymentStatus: "paid", paidAmount: order.total });
  await client("get", "tickets/" + order.id + "/0", customerCookie).expect(200);
  const result = await client("post", "requests", customerCookie).send({
    kind: "reschedule", orderId: order.id, itemIndex: 0, departureId: next.id, reason: "Đổi ngày khởi hành"
  }).expect(200);
  await adminTravel("post", result.body.data.id + "/decision").send({ action: "approve" }).expect(200);
  assert.equal((await Departure.findById(first.id)).stockAdult, 5);
  assert.equal((await Departure.findById(next.id)).stockAdult, 4);
  assert.equal((await Order.findById(order.id)).items[0].departureId, next.id);
  assert.equal(await Ticket.countDocuments({ orderId: order.id }), 0);
});

test("Đổi lịch từ chối vé đã check-in và giữ nguyên lịch, tồn, vé", async () => {
  const { customer, cookie: customerCookie } = await makeCustomer();
  await Tour.updateOne({ _id: tour.id }, { managedDepartures: true });
  const values = { tourId: tour.id, priceNewAdult: 1000000, priceNewChildren: 500000,
    priceNewBaby: 0, stockAdult: 5, stockChildren: 5, stockBaby: 5 };
  const first = await Departure.create({ ...values, departureDate: new Date(Date.now() + 10 * 86400000) });
  const next = await Departure.create({ ...values, departureDate: new Date(Date.now() + 20 * 86400000) });
  const body = payload({ paymentMethod: "money" });
  body.items[0].departureId = first.id;
  const order = await booking.create(body, { customerId: customer.id, customerEmail: customer.email });
  await Order.updateOne({ _id: order.id }, { paymentStatus: "paid", paidAmount: order.total });
  await client("get", "tickets/" + order.id + "/0", customerCookie).expect(200);
  const Ticket = require("../models/travel-ticket.model");
  await Ticket.updateOne({ orderId: order.id, itemIndex: 0 }, { checkedAt: new Date() });
  const requestResult = await client("post", "requests", customerCookie).send({
    kind: "reschedule", orderId: order.id, itemIndex: 0, departureId: next.id, reason: "Đổi ngày khởi hành"
  }).expect(200);
  await adminTravel("post", requestResult.body.data.id + "/decision").send({ action: "approve" }).expect(409);
  assert.equal((await Departure.findById(first.id)).stockAdult, 4);
  assert.equal((await Departure.findById(next.id)).stockAdult, 5);
  assert.equal((await Order.findById(order.id)).items[0].departureId, first.id);
  assert.ok(await Ticket.findOne({ orderId: order.id, itemIndex: 0, checkedAt: { $exists: true } }));
});

test("Nhắc hạn thanh toán chỉ tạo thông báo một lần cho đơn cọc còn nợ đã đến hạn", async () => {
  const { customer } = await makeCustomer();
  const due = await makeOrder(customer);
  const future = await makeOrder(customer);
  await Order.updateOne({ _id: due.id }, { $set: {
    paidAmount: 300000, paymentStatus: "unpaid", balanceDueAt: new Date(Date.now() - 1000)
  } });
  await Order.updateOne({ _id: future.id }, { $set: {
    paidAmount: 300000, paymentStatus: "unpaid", balanceDueAt: new Date(Date.now() + 86400000)
  } });
  const operations = require("../helpers/operations.helper");
  await operations.processMail();
  await operations.processMail();
  assert.equal(await Notice.countDocuments({ key: due.id + ":balance-due" }), 1);
  assert.equal(await Notice.countDocuments({ key: future.id + ":balance-due" }), 0);
});

test("Khiếu nại chỉ thuộc khách sở hữu đơn và được xử lý đúng trạng thái", async () => {
  const first = await makeCustomer();
  const order = await makeOrder(first.customer);
  const other = await Customer.create({ email: "complaint-other@example.com" });
  const otherCookie = "customer_token=" + auth.sign(other);
  const body = { orderId: order.id, subject: "Phản ánh lịch trình", content: "Lịch trình cần được kiểm tra lại." };
  const send = (cookie) => request(app).post("/api/v1/complaints").set("Cookie", cookie);
  await request(app).get("/api/v1/complaints").expect(401);
  await send(otherCookie).send(body).expect(404);
  await send(first.cookie).send({ ...body, subject: "a" }).expect(400);
  const result = await send(first.cookie).send(body).expect(201);
  const id = result.body.data.id;
  const update = (data) => request(app).patch("/api/v1/admin/operations/complaints/" + id)
    .set("Cookie", cookie).send(data);
  await update({ status: "resolved", response: "Đã xử lý", version: 0 }).expect(409);
  await update({ status: "processing", response: "", version: 0 }).expect(200);
  await update({ status: "resolved", response: "", version: 1 }).expect(400);
  await update({ status: "resolved", response: "Đã kiểm tra lịch trình.", version: 0 }).expect(409);
  await update({ status: "resolved", response: "Đã kiểm tra lịch trình.", version: 1 }).expect(200);
  const list = await request(app).get("/api/v1/complaints").set("Cookie", first.cookie).expect(200);
  assert.equal(list.body.data.items[0].status, "resolved");
  assert.equal(list.body.data.items[0].response, "Đã kiểm tra lịch trình.");
  const otherList = await request(app).get("/api/v1/complaints").set("Cookie", otherCookie).expect(200);
  assert.equal(otherList.body.data.items.length, 0);
  assert.equal(otherList.body.data.total, 0);
  await request(app).get("/api/v1/admin/operations/complaints").set("Cookie", first.cookie).expect(401);
});

test("Công nợ chỉ tính phần còn thu của đơn chưa hủy", async () => {
  const first = await makeCustomer();
  const order = await makeOrder(first.customer);
  await Order.updateOne({ _id: order.id }, {
    $set: { paidAmount: 300000, balanceDueAt: new Date(Date.now() - 86400000), paymentStatus: "unpaid" }
  });
  const endpoint = (filter) => request(app).get("/api/v1/admin/business/receivables?filter=" + filter)
    .set("Cookie", cookie);
  await endpoint("invalid").expect(400);
  const result = await endpoint("overdue").expect(200);
  assert.equal(result.body.data.count, 1);
  assert.equal(result.body.data.balance, order.total - 300000);
  await Order.updateOne({ _id: order.id }, { $set: { status: "cancel" } });
  const cancelled = await endpoint("all").expect(200);
  assert.equal(cancelled.body.data.count, 0);
});

test("Hợp đồng lưu dự thảo, chốt và tải PDF", async () => {
  const first = await makeCustomer();
  const order = await makeOrder(first.customer);
  const base = "/api/v1/admin/operations/contracts";
  const create = () => request(app).post(base).set("Cookie", cookie);
  const terms = "Điều khoản chuyến đi theo thỏa thuận của hai bên.";
  await create().send({ orderId: order.id, terms: "ngắn" }).expect(400);
  const result = await create().send({ orderId: order.id, terms }).expect(201);
  await create().send({ orderId: order.id, terms }).expect(409);
  const id = result.body.data.id;
  await request(app).patch(base + "/" + id).set("Cookie", cookie)
    .send({ terms, finalize: true }).expect(200);
  await request(app).patch(base + "/" + id).set("Cookie", cookie)
    .send({ terms, finalize: false }).expect(409);
  const pdf = await request(app).get(base + "/" + id + "/pdf")
    .set("Cookie", cookie).expect(200).expect("Content-Type", /application\/pdf/);
  assert.equal(pdf.body.subarray(0, 4).toString(), "%PDF");
});

test("Mời đánh giá gắn link theo từng tour, tôn trọng đồng ý và không gửi trùng", async () => {
  const first = await makeCustomer();
  const order = await makeOrder(first.customer);
  const extraTour = await Tour.create({
    name: "Tour Đà Nẵng",
    category: tour.category,
    status: "active",
    locations: [city.id],
    departureDate: new Date(Date.now() + 12 * 86400000),
    stockAdult: 2,
    priceAdult: 1000000,
    priceNewAdult: 1000000
  });
  await Order.updateOne({ _id: order.id }, {
    $set: {
      status: "done",
      paymentStatus: "paid",
      paidAmount: order.total,
      fullName: "<img src=x>"
    },
    $push: {
      items: {
        $each: [
          {
            tourId: extraTour.id,
            locationFrom: city.id,
            quantityAdult: 1,
            quantityChildren: 0,
            quantityBaby: 0,
            departureDate: extraTour.departureDate,
            name: extraTour.name,
            slug: extraTour.slug
          },
          {
            tourId: tour.id,
            locationFrom: city.id,
            quantityAdult: 1,
            quantityChildren: 0,
            quantityBaby: 0,
            departureDate: tour.departureDate,
            name: tour.name,
            slug: tour.slug
          }
        ]
      }
    }
  });
  const legacyOrder = await makeOrder(first.customer);
  await Order.updateOne({ _id: legacyOrder.id }, {
    $set: { status: "done", paymentStatus: "paid", paidAmount: legacyOrder.total }
  });
  const operations = require("../helpers/operations.helper");
  const mail = require("../helpers/mail.helper");
  const { Mail } = require("../models/operations.model");
  const original = mail.sendMail;
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_PASS;
  const frontend = process.env.FRONTEND_URL;
  const sent = [];
  process.env.GMAIL_USER = "test@example.com";
  process.env.GMAIL_PASS = "test";
  process.env.FRONTEND_URL = "https://tours.example.test";
  mail.sendMail = async (...args) => { sent.push(args); };
  try {
    await operations.processMail();
    const orderPrefix = "review-followup:" + order.id + ":";
    assert.equal(await Mail.countDocuments({ key: { $regex: "^" + orderPrefix } }), 0);
    await request(app).patch("/api/v1/customer/review-preference").set("Cookie", first.cookie)
      .send({ enabled: true }).expect(200);
    await Mail.create({
      key: "review-followup:" + legacyOrder.id,
      email: first.customer.email,
      subject: "Thư mời đã gửi trước đây",
      content: "Nội dung thư mời cũ",
      status: "sent"
    });
    await Promise.all([operations.processMail(), operations.processMail()]);
    await operations.processMail();
    const invitations = sent.filter(args => String(args[1]).includes("Mời đánh giá"));
    assert.equal(await Mail.countDocuments({ key: { $regex: "^" + orderPrefix } }), 2);
    assert.equal(await Mail.countDocuments({ key: "review-followup:" + legacyOrder.id + ":" + tour.id }), 0);
    assert.equal(invitations.length, 2);
    assert.ok(invitations.some(args => String(args[1]).includes(tour.name) &&
      String(args[2]).includes(`https://tours.example.test/tour/${tour.slug}#verified-reviews-title`)));
    assert.ok(invitations.some(args => String(args[1]).includes(extraTour.name) &&
      String(args[2]).includes(`https://tours.example.test/tour/${extraTour.slug}#verified-reviews-title`)));
    assert.ok(invitations.every(args => String(args[2]).includes("&lt;img src=x&gt;")));

    await request(app).patch("/api/v1/customer/review-preference").set("Cookie", first.cookie)
      .send({ enabled: false }).expect(200);
    const queuedAfterOptOut = await Mail.create({
      key: "review-followup:queued-after-opt-out",
      email: first.customer.email,
      subject: "Mời đánh giá tour",
      content: "Không được gửi sau khi khách tắt nhận thư.",
      nextAt: new Date(Date.now() - 1000)
    });
    await operations.processMail();
    assert.equal((await Mail.findById(queuedAfterOptOut.id)).status, "failed");
    assert.equal(sent.filter(args => String(args[1]).includes("Mời đánh giá")).length, 2);
  } finally {
    mail.sendMail = original;
    if(user === undefined) delete process.env.GMAIL_USER; else process.env.GMAIL_USER = user;
    if(pass === undefined) delete process.env.GMAIL_PASS; else process.env.GMAIL_PASS = pass;
    if(frontend === undefined) delete process.env.FRONTEND_URL; else process.env.FRONTEND_URL = frontend;
  }
});

test("Công nợ đối tác chặn chi trùng và chi vượt", async () => {
  const partner = await Partner.create({ type: "hotel", name: "Khách sạn thử" });
  const base = "/api/v1/admin/business/payables";
  const result = await request(app).post(base).set("Cookie", cookie).send({
    partnerId: partner.id, tourId: tour.id, reference: "HD-TEST-001",
    amount: 1000000, dueAt: "2027-01-01"
  }).expect(201);
  const path = base + "/" + result.body.data.id + "/payments";
  const pay = (body) => request(app).post(path).set("Cookie", cookie).send(body);
  await pay({ reference: "CHI-001", amount: 600000 }).expect(200);
  await pay({ reference: "CHI-001", amount: 100000 }).expect(409);
  await pay({ reference: "CHI-002", amount: 500000 }).expect(409);
  await request(app).delete("/api/v1/admin/business/partners/" + partner.id)
    .set("Cookie", cookie).expect(409);
  const paid = await pay({ reference: "CHI-002", amount: 400000 }).expect(200);
  assert.equal(paid.body.data.paid, 1000000);
});
