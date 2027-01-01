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
const CustomerAccount = require("../models/customer-account.model");
const booking = require("../helpers/booking.helper");
const payment = require("../helpers/payment.helper");
const categories = require("../helpers/category.helper");
const {
  permissionList
} = require("../config/variable.config");
let mongo, dbPath, city, root, child, leaf, tour, account, cookie, customerCookie;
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
const placeOrder = body => request(app).post("/api/v1/order/create").set("Cookie", customerCookie).send(body);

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
  const customer = await CustomerAccount.create({ email: "operations-customer@example.com", fullName: "Khách kiểm thử", phone: "0901234567" });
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

const Departure = require("../models/departure.model");
const { Customer, Refund, Mail, Audit, Passenger } = require("../models/operations.model");
const Partner = require("../models/partner.model");
const PartnerAssignment = require("../models/partner-assignment.model");
const RoomingList = require("../models/rooming-list.model");
const SalesQuote = require("../models/sales-quote.model");
const admin = (method, path) => request(app)[method]("/api/v1/admin/" + path).set("Cookie", cookie);
const departure = () => ({
  tourId: tour.id, departureDate: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10),
  priceNewAdult: 1500000, priceNewChildren: 700000, priceNewBaby: 0,
  stockAdult: 2, stockChildren: 2, stockBaby: 2, status: "active"
});
test("Lịch khởi hành dùng giá và tồn riêng, hủy trả đúng lịch", async () => {
  const created = await admin("post", "departure/create").send(departure());
  assert.equal(created.status, 200);
  const d = await Departure.findOne();
  const body = payload({ email: "guest@example.com", reminderOptIn: true });
  body.items[0].departureId = d.id;
  const result = await placeOrder(body);
  assert.equal(result.body.code, "success");
  const order = await Order.findOne();
  assert.equal(order.total, 1500000);
  assert.equal((await Departure.findById(d.id)).stockAdult, 1);
  assert.equal((await Tour.findById(tour.id)).stockAdult, 2);
  assert.equal(await Mail.countDocuments({}), 1);
  assert.equal((await admin("patch", "order/edit/" + order.id).send({ fullName: order.fullName, phone: order.phone, paymentMethod: order.paymentMethod, status: "cancel", paymentStatus: "unpaid" })).status, 200);
  assert.equal((await Departure.findById(d.id)).stockAdult, 2);
});
test("Không chọn lịch hoặc vượt chỗ không tạo đơn", async () => {
  await admin("post", "departure/create").send(departure());
  const d = await Departure.findOne();
  const missing = await placeOrder(payload());
  assert.equal(missing.status, 400);
  const body = payload();
  body.items[0].departureId = d.id;
  body.items[0].quantityAdult = 3;
  assert.equal((await placeOrder(body)).status, 400);
  assert.equal(await Order.countDocuments(), 0);
});
test("Xác nhận thu tiền thủ công tạo giao dịch đã thanh toán để đối soát", async () => {
  await placeOrder(payload({ paymentMethod: "money" }));
  const order = await Order.findOne();
  const body = {
    fullName: order.fullName,
    phone: order.phone,
    paymentMethod: order.paymentMethod,
    paymentStatus: "paid",
    status: order.status
  };
  assert.equal((await admin("patch", "order/edit/" + order.id).send(body)).status, 200);
  const saved = await Order.findById(order.id);
  const transaction = await Payment.findOne({ orderId: order.id, provider: "manual" });
  assert.equal(saved.paymentStatus, "paid");
  assert.equal(saved.paidAmount, saved.total);
  assert.equal(transaction.status, "paid");
  assert.equal(transaction.amount, saved.total);
  assert.match(transaction.reference, /^MANUAL-/);
  assert.equal((await admin("patch", "order/edit/" + order.id).send(body)).status, 200);
  assert.equal(await Payment.countDocuments({ orderId: order.id, provider: "manual" }), 1);
});
test("Điều hành chuyến yêu cầu đủ checklist và xử lý sự cố trước khi chốt", async () => {
  await admin("post", "departure/create").send(departure());
  const row = await Departure.findOne();
  const base = `departure-operations/${row.id}`;
  assert.equal((await admin("patch", base + "/status").send({ status: "ready" })).status, 400);
  assert.equal((await admin("patch", base + "/status").send({ status: "preparing" })).status, 200);
  for(const key of ["supplier", "transport", "guide", "passengers", "documents", "customer"]) {
    assert.equal((await admin("patch", base + "/checklist").send({ key, done: true })).status, 200);
  }
  assert.equal((await admin("patch", base + "/status").send({ status: "ready" })).status, 200);
  assert.equal((await admin("patch", base + "/status").send({ status: "in-progress" })).status, 200);
  const orderBody = payload();
  orderBody.items[0].departureId = row.id;
  await placeOrder(orderBody);
  assert.equal((await admin("post", base + "/itinerary-changes").send({
    summary: "Điểm tập trung chuyển sang sảnh B",
    reason: "Sảnh A đang sửa chữa."
  })).status, 200);
  const CustomerNotice = require("../models/customer-notice.model");
  assert.equal(await CustomerNotice.countDocuments({ title: "Cập nhật lịch trình tour" }), 1);
  const created = await admin("post", base + "/incidents").send({ title: "Xe đến muộn", priority: "high" });
  assert.equal(created.status, 200);
  assert.equal((await admin("patch", base + "/status").send({ status: "completed" })).status, 200);
  assert.equal((await admin("patch", base + "/status").send({ status: "closed", closeSummary: "Đoàn hoàn thành an toàn." })).status, 400);
  const incidentId = created.body.data.incidents[0]._id;
  assert.equal((await admin("patch", base + "/incidents/" + incidentId).send({ resolution: "Đổi xe dự phòng và đón đủ khách." })).status, 200);
  assert.equal((await admin("patch", base + "/status").send({ status: "closed", closeSummary: "Đoàn hoàn thành an toàn." })).status, 200);

  const order = await Order.findOne({ "items.departureId": row.id });
  await Order.updateOne({ _id: order.id }, { paymentStatus: "paid", paidAmount: order.total });
  await Refund.create({ orderId: order.id, amount: 100000, reason: "Hoàn một phần", status: "completed" });
  const Expense = require("../models/tour-expense.model");
  const expenseResponse = await admin("post", "business/expenses").send({
    tourId: tour.id, departureId: row.id, partnerId: "", title: "Xe đưa đón",
    planned: 400000, actual: 350000, incurredAt: new Date().toISOString(), notes: ""
  });
  assert.equal(expenseResponse.status, 200);
  await Expense.create({ tourId: tour.id, title: "Chi phí tour chung", planned: 900000, actual: 900000, incurredAt: new Date(), deleted: false });

  const financeRole = await Role.create({ name: "Kế toán kiểm thử", permissions: ["finance-reconcile"] });
  const financeAccount = await Account.create({ fullName: "Kế toán", email: "finance@example.com", password: await bcrypt.hash("Finance123!", 4), status: "active", role: financeRole.id });
  const financeAdmin = (method, path) => request(app)[method]("/api/v1/admin/" + path).set("Cookie", token(financeAccount));
  const financeList = await financeAdmin("get", "departure-settlement/list");
  assert.equal(financeList.status, 200);
  assert.deepEqual(financeList.body.data.permissions, ["finance-reconcile"]);
  assert.notEqual((await financeAdmin("get", "departure-operations/list")).status, 200);
  const orderRole = await Role.create({ name: "Chỉ xem đơn kiểm thử", permissions: ["order-view"] });
  const orderAccount = await Account.create({ fullName: "Nhân viên đơn hàng", email: "orders@example.com", password: await bcrypt.hash("Orders123!", 4), status: "active", role: orderRole.id });
  assert.equal((await request(app).get("/api/v1/admin/departure-settlement/list").set("Cookie", token(orderAccount))).status, 403);
  const preview = await financeAdmin("get", "departure-settlement/" + row.id);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.data.settlement.orderCount, 1);
  assert.equal(preview.body.data.settlement.refunded, 100000);
  assert.equal(preview.body.data.settlement.actualExpenses, 350000);
  assert.equal(preview.body.data.settlement.profit, order.total - 450000);
  const concurrentConfirmations = await Promise.all([
    financeAdmin("post", "departure-settlement/" + row.id).send({ notes: "Đã đối chiếu chứng từ." }),
    financeAdmin("post", "departure-settlement/" + row.id).send({})
  ]);
  assert.deepEqual(concurrentConfirmations.map(response => response.status).sort(), [200, 409]);
  assert.equal(await Audit.countDocuments({ action: "departure.settlement.confirmed", entityId: row.id }), 1);
  const lockedExpense = await admin("patch", "business/expenses/" + expenseResponse.body.data.id).send({
    tourId: tour.id, departureId: row.id, partnerId: "", title: "Sửa sau quyết toán",
    planned: 400000, actual: 350000, incurredAt: new Date().toISOString(), notes: ""
  });
  assert.equal(lockedExpense.status, 400);
  const exported = await financeAdmin("get", "departure-settlement/" + row.id + "/export").buffer(true).parse((response, callback) => {
    const chunks = [];
    response.on("data", chunk => chunks.push(chunk));
    response.on("end", () => callback(null, Buffer.concat(chunks)));
  });
  assert.equal(exported.status, 200);
  assert.match(exported.headers["content-type"], /spreadsheetml/);
  assert.equal(exported.body.subarray(0, 2).toString(), "PK");
});

test("Quyết toán phân bổ giảm giá và hoàn tiền đúng tỷ trọng giữa hai lịch", async () => {
  await Coupon.create({ code: "SETTLEMENT10", percent: 10, expiresAt: new Date(Date.now() + 86400000), status: "active" });
  const firstDate = new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10);
  const secondDate = new Date(Date.now() + 26 * 86400000).toISOString().slice(0, 10);
  await admin("post", "departure/create").send({ ...departure(), departureDate: firstDate, priceNewAdult: 1500000 }).expect(200);
  await admin("post", "departure/create").send({ ...departure(), departureDate: secondDate, priceNewAdult: 500000 }).expect(200);
  const [first, second] = await Departure.find({}).sort({ departureDate: 1 }).lean();
  const orderBody = payload({
    paymentMethod: "money",
    couponCode: "SETTLEMENT10",
    items: [
      { tourId: tour.id, departureId: String(first._id), locationFrom: city.id, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 },
      { tourId: tour.id, departureId: String(second._id), locationFrom: city.id, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }
    ]
  });
  await placeOrder(orderBody).expect(200);
  const order = await Order.findOne();
  assert.equal(order.subTotal, 2000000);
  assert.equal(order.discount, 200000);
  await Order.updateOne({ _id: order.id }, { paymentStatus: "paid", paidAmount: order.total });
  await Refund.create({ orderId: order.id, amount: 100000, reason: "Hoàn một phần", status: "completed" });
  const DepartureOperations = require("../models/departure-operations.model");
  await DepartureOperations.create([
    { departureId: first._id, status: "closed" },
    { departureId: second._id, status: "closed" }
  ]);
  const financeRole = await Role.create({ name: "Kế toán phân bổ kiểm thử", permissions: ["finance-reconcile"] });
  const financeAccount = await Account.create({ fullName: "Kế toán", email: "finance-allocation@example.com", password: await bcrypt.hash("Finance123!", 4), status: "active", role: financeRole.id });
  const financeAdmin = (method, path) => request(app)[method]("/api/v1/admin/" + path).set("Cookie", token(financeAccount));
  const firstResult = await financeAdmin("get", "departure-settlement/" + first._id);
  const secondResult = await financeAdmin("get", "departure-settlement/" + second._id);
  assert.equal(firstResult.status, 200);
  assert.equal(secondResult.status, 200);
  const firstSettlement = firstResult.body.data.settlement;
  const secondSettlement = secondResult.body.data.settlement;
  assert.deepEqual(
    [firstSettlement.grossRevenue, firstSettlement.allocatedDiscount, firstSettlement.refunded, firstSettlement.revenue],
    [1500000, 150000, 75000, 1275000]
  );
  assert.deepEqual(
    [secondSettlement.grossRevenue, secondSettlement.allocatedDiscount, secondSettlement.refunded, secondSettlement.revenue],
    [500000, 50000, 25000, 425000]
  );
  assert.equal(firstSettlement.revenue + secondSettlement.revenue, order.total - 100000);
});
test("Báo cáo dòng tiền tính thu cọc, hoàn tất, công nợ và xuất Excel đúng quyền", async () => {
  const depositOrder = await Order.create({
    code: "CASHFLOW-DEPOSIT",
    fullName: "Khách đặt cọc",
    phone: "0900000001",
    items: [
      {
        tourId: tour.id,
        locationFrom: city.id,
        quantityAdult: 1,
        quantityChildren: 0,
        quantityBaby: 0,
      },
    ],
    subTotal: 1000,
    total: 1000,
    paidAmount: 300,
    paymentPlan: "deposit",
    paymentStatus: "unpaid",
    status: "initial",
  });
  const pendingOrder = await Order.create({
    code: "CASHFLOW-PENDING",
    fullName: "Khách chờ thanh toán",
    phone: "0900000002",
    items: [
      {
        tourId: tour.id,
        locationFrom: city.id,
        quantityAdult: 1,
        quantityChildren: 0,
        quantityBaby: 0,
      },
    ],
    subTotal: 500,
    total: 500,
    paidAmount: 0,
    paymentStatus: "unpaid",
    status: "initial",
  });
  await Payment.create([
    {
      reference: "CASHFLOW-PAID",
      orderId: depositOrder.id,
      provider: "manual",
      amount: 300,
      status: "paid",
      paidAt: new Date("2026-06-15T08:00:00.000Z"),
    },
    {
      reference: "CASHFLOW-PENDING-TX",
      orderId: pendingOrder.id,
      provider: "vnpay",
      amount: 500,
      status: "pending",
      createdAt: new Date("2026-06-16T08:00:00.000Z"),
    },
    {
      reference: "CASHFLOW-FAILED-TX",
      orderId: pendingOrder.id,
      provider: "vnpay",
      amount: 500,
      status: "failed",
      updatedAt: new Date("2026-06-17T08:00:00.000Z"),
    },
  ]);
  await Refund.create([
    {
      orderId: depositOrder.id,
      amount: 100,
      reason: "Hoàn một phần",
      status: "completed",
      reference: "REFUND-DONE",
      completedAt: new Date("2026-06-20T08:00:00.000Z"),
    },
    {
      orderId: pendingOrder.id,
      amount: 50,
      reason: "Chờ duyệt",
      status: "requested",
      reference: "REFUND-WAIT",
    },
  ]);

  const Expense = require("../models/tour-expense.model");
  const Partner = require("../models/partner.model");
  const PartnerPayable = require("../models/partner-payable.model");
  const DepartureOperations = require("../models/departure-operations.model");
  await Expense.create([
    {
      tourId: tour.id,
      title: "Xe đoàn",
      planned: 400,
      actual: 350,
      incurredAt: new Date("2026-06-18T08:00:00.000Z"),
      deleted: false,
    },
    {
      tourId: tour.id,
      title: "Đã xóa",
      planned: 100,
      actual: 100,
      incurredAt: new Date("2026-06-18T08:00:00.000Z"),
      deleted: true,
    },
  ]);
  const partner = await Partner.create({ type: "vehicle", name: "Nhà xe thử" });
  await PartnerPayable.create({
    partnerId: partner.id,
    tourId: tour.id,
    reference: "PAYABLE-CASHFLOW",
    amount: 500,
    paid: 200,
    dueAt: new Date("2027-01-01T00:00:00.000Z"),
    createdBy: "test-account",
    payments: [
      {
        reference: "PARTNER-TRANSFER-1",
        amount: 200,
        actor: "test-account",
        at: new Date("2026-06-19T08:00:00.000Z"),
      },
    ],
  });

  const scheduledDeparture = await Departure.create({
    tourId: tour.id,
    departureDate: new Date(Date.now() + 20 * 86400000),
    priceNewAdult: 1500000,
    priceNewChildren: 700000,
    priceNewBaby: 0,
    stockAdult: 2,
    stockChildren: 2,
    stockBaby: 2,
    status: "active",
  });
  await DepartureOperations.create({
    departureId: scheduledDeparture.id,
    settlement: {
      status: "confirmed",
      confirmedBy: "test-account",
      confirmedAt: new Date("2026-06-22T08:00:00.000Z"),
      orderCount: 1,
      grossRevenue: 1000,
      allocatedDiscount: 0,
      refunded: 100,
      revenue: 900,
      actualExpenses: 350,
      profit: 550,
      orders: [
        {
          orderId: depositOrder.id,
          code: depositOrder.code,
          gross: 1000,
          discount: 0,
          refunded: 100,
          revenue: 900,
        },
      ],
    },
  });

  const financeRole = await Role.create({
    name: "Kế toán báo cáo kiểm thử",
    permissions: ["finance-reconcile"],
  });
  const financeAccount = await Account.create({
    fullName: "Kế toán báo cáo",
    email: "finance-report@example.com",
    password: await bcrypt.hash("Finance123!", 4),
    status: "active",
    role: financeRole.id,
  });
  const finance = (method, path) =>
    request(app)
      [method]("/api/v1/admin/" + path)
      .set("Cookie", token(financeAccount));
  const response = await finance(
    "get",
    "finance-report/list?from=2026-06-01&to=2026-06-30",
  );
  assert.equal(response.status, 200);
  assert.deepEqual(
    [
      response.body.data.summary.received,
      response.body.data.summary.refunded,
      response.body.data.summary.netReceived,
    ],
    [300, 100, 200],
  );
  assert.deepEqual(
    [
      response.body.data.summary.plannedExpenses,
      response.body.data.summary.actualExpenses,
      response.body.data.summary.partnerPaid,
    ],
    [400, 350, 200],
  );
  assert.deepEqual(
    [
      response.body.data.summary.customerReceivable,
      response.body.data.summary.partnerPayable,
    ],
    [1200, 300],
  );
  assert.equal(response.body.data.payments.length, 1);
  assert.equal(response.body.data.refunds.length, 1);
  assert.equal(response.body.data.settlements[0].difference, 700);
  assert.equal(response.body.data.summary.settlementDifferenceCount, 1);

  assert.equal(
    (await finance("get", "finance-report/list?from=2026-02-30&to=2026-03-01"))
      .status,
    400,
  );
  const exported = await finance(
    "get",
    "finance-report/export?from=2026-06-01&to=2026-06-30",
  )
    .buffer(true)
    .parse((response, callback) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => callback(null, Buffer.concat(chunks)));
    });
  assert.equal(exported.status, 200);
  assert.match(exported.headers["content-type"], /spreadsheetml/);
  assert.equal(exported.body.subarray(0, 2).toString(), "PK");

  const orderRole = await Role.create({
    name: "Chỉ xem đơn",
    permissions: ["order-view"],
  });
  const orderAccount = await Account.create({
    fullName: "Nhân viên đơn",
    email: "finance-report-denied@example.com",
    password: await bcrypt.hash("Orders123!", 4),
    status: "active",
    role: orderRole.id,
  });
  const orderUser = (path) =>
    request(app)
      .get("/api/v1/admin/finance-report/" + path)
      .set("Cookie", token(orderAccount));
  assert.equal(
    (await orderUser("list?from=2026-06-01&to=2026-06-30")).status,
    403,
  );
  assert.equal(
    (await orderUser("export?from=2026-06-01&to=2026-06-30")).status,
    403,
  );
});
test("CRM cập nhật và kiểm tra lịch hẹn", async () => {
  const body = { phone: "0901234567", name: "Lan", preferences: "", notes: "", followUpAt: null, followUpStatus: "pending" };
  assert.equal((await admin("put", "operations/customer").send(body)).status, 400);
  body.followUpAt = "2027-01-10";
  assert.equal((await admin("put", "operations/customer").send(body)).status, 200);
  const profile = await Customer.findOne({ phone: body.phone });
  assert.equal(profile.pipelineStage, "lead");
  assert.equal(profile.source, "other");
  assert.equal(profile.version, 1);
  const advanced = await admin("put", "operations/customer").send({
    ...body,
    pipelineStage: "qualified",
    source: "phone",
    estimatedValue: 2500000,
    version: 1
  });
  assert.equal(advanced.status, 200);
  assert.equal(advanced.body.data.customer.pipelineStage, "qualified");
  assert.equal(advanced.body.data.customer.version, 2);
  assert.ok(advanced.body.data.customer.lastContactAt);
  assert.deepEqual(advanced.body.data.customer.pipelineHistory.map(event => event.stage), ["lead", "qualified"]);
  assert.equal((await admin("put", "operations/customer").send({
    ...body,
    pipelineStage: "proposal",
    source: "phone",
    estimatedValue: 2500000,
    version: 1
  })).status, 409);
  body.notes = "Gọi lại";
  assert.equal((await admin("put", "operations/customer").send(body)).status, 200);
  assert.equal(await Customer.countDocuments(), 1);
  assert.equal((await Customer.findOne()).notes, "Gọi lại");
  assert.equal((await Customer.findOne()).version, 3);
  const pipeline = (await admin("get", "operations/list")).body.data.customerPipeline;
  assert.equal(pipeline.counts.qualified, 1);
  const Audit = require("../models/operations.model").Audit;
  assert.equal(await Audit.countDocuments({ action: "customer.pipeline.updated", entityId: body.phone }), 3);
});
test("Sales Pipeline tạo khách, chống trùng, phân công, báo giá và chuyển đơn idempotent", async () => {
  const path = "operations/pipeline";
  const body = {
    phone: "0907654321",
    name: "Khách pipeline",
    source: "chat",
    destinations: "Hà Giang",
    partySize: 2,
    notes: "Muốn đi cuối tuần",
    estimatedValue: 2200000,
    followUpAt: new Date(Date.now() + 86400000).toISOString(),
    ownerId: account.id
  };
  const created = await admin("post", path).send(body).expect(200);
  const leadId = created.body.data.lead.id;
  assert.equal(created.body.data.lead.pipelineStage, "lead");
  assert.equal(created.body.data.lead.owner, account.id);
  assert.equal((await admin("post", path).send(body)).status, 409);
  assert.equal((await admin("get", path + "?source=chat&keyword=Hà%20Giang")).body.data.items[0].id, leadId);

  assert.equal((await admin("put", path + "/" + leadId).send({
    name: body.name,
    source: body.source,
    destinations: body.destinations,
    partySize: body.partySize,
    notes: body.notes,
    estimatedValue: body.estimatedValue,
    pipelineStage: "lost",
    lostReason: "",
    followUpAt: body.followUpAt,
    ownerId: account.id,
    version: 1
  })).status, 400);

  const quoteResponse = await admin("post", path + "/" + leadId + "/quotes").send({
    tourId: tour.id,
    departureId: "",
    locationFrom: city.id,
    guests: 1,
    note: "Giá áp dụng theo lịch hiện tại"
  }).expect(200);
  const quote = quoteResponse.body.data.quote;
  assert.equal(quote.total, 1000000);
  assert.equal(quote.status, "draft");
  const sent = await admin("patch", path + "/" + leadId + "/quotes/" + quote.id)
    .send({ status: "sent", version: quote.version }).expect(200);
  assert.equal((await Customer.findById(leadId)).pipelineStage, "proposal");
  await admin("patch", path + "/" + leadId + "/quotes/" + quote.id)
    .send({ status: "accepted", version: sent.body.data.quote.version }).expect(200);
  const competingQuote = (await admin("post", path + "/" + leadId + "/quotes").send({
    tourId: tour.id,
    departureId: "",
    locationFrom: city.id,
    guests: 1,
    note: "Báo giá thay thế"
  }).expect(200)).body.data.quote;
  const competingSent = await admin("patch", path + "/" + leadId + "/quotes/" + competingQuote.id)
    .send({ status: "sent", version: competingQuote.version }).expect(200);
  await admin("patch", path + "/" + leadId + "/quotes/" + competingQuote.id)
    .send({ status: "accepted", version: competingSent.body.data.quote.version }).expect(200);

  const quoteIds = [quote.id, competingQuote.id];
  const conversions = await Promise.all(quoteIds.map((quoteId) =>
    admin("post", path + "/" + leadId + "/quotes/" + quoteId + "/convert")
      .send({ paymentMethod: "money" })
  ));
  assert.deepEqual(conversions.map((result) => result.status).sort(), [200, 409]);
  const winningIndex = conversions.findIndex((result) => result.status === 200);
  const winningQuoteId = quoteIds[winningIndex];
  const converted = conversions[winningIndex];
  assert.equal(converted.body.data.order.total, 1000000);
  assert.equal(await Order.countDocuments({ bookingRequestKey: "sales-quote:" + winningQuoteId }), 1);
  assert.equal((await Tour.findById(tour.id)).stockAdult, 1);
  assert.equal((await Customer.findById(leadId)).pipelineStage, "won");
  assert.equal((await Customer.findById(leadId)).version, 3);

  const replay = await admin("post", path + "/" + leadId + "/quotes/" + winningQuoteId + "/convert")
    .send({ paymentMethod: "money" }).expect(200);
  assert.equal(replay.body.data.idempotent, true);
  assert.equal(replay.body.data.order.id, converted.body.data.order.id);
  assert.equal(await Order.countDocuments({ bookingRequestKey: "sales-quote:" + winningQuoteId }), 1);
  assert.equal((await Tour.findById(tour.id)).stockAdult, 1);

  const readOnlyRole = await Role.create({ name: "Sales pipeline restricted", permissions: [] });
  const readOnly = await Account.create({
    fullName: "Chỉ xem",
    email: "pipeline-restricted@example.com",
    password: await bcrypt.hash("Admin123!", 4),
    status: "active",
    role: readOnlyRole.id
  });
  assert.equal((await request(app).get("/api/v1/admin/operations/pipeline")
    .set("Cookie", token(readOnly))).status, 403);
});
test("Sales Pipeline từ chối chuyển đơn nếu giá báo đã đổi và giữ nguyên tồn chỗ", async () => {
  const path = "operations/pipeline";
  const created = await admin("post", path).send({
    phone: "0907654322", name: "Khách báo giá cũ", source: "phone",
    destinations: "Hà Giang", partySize: 1, notes: "", estimatedValue: 1000000,
    followUpAt: null, ownerId: ""
  }).expect(200);
  const leadId = created.body.data.lead.id;
  const quote = (await admin("post", path + "/" + leadId + "/quotes").send({
    tourId: tour.id, departureId: "", locationFrom: city.id, guests: 1, note: ""
  }).expect(200)).body.data.quote;
  const sent = await admin("patch", path + "/" + leadId + "/quotes/" + quote.id)
    .send({ status: "sent", version: quote.version }).expect(200);
  const accepted = await admin("patch", path + "/" + leadId + "/quotes/" + quote.id)
    .send({ status: "accepted", version: sent.body.data.quote.version }).expect(200);
  await Tour.updateOne({ _id: tour.id }, { $set: { priceNewAdult: 1200000 } });
  const result = await admin("post", path + "/" + leadId + "/quotes/" + quote.id + "/convert")
    .send({ paymentMethod: "money" }).expect(409);
  assert.match(result.body.message, /Giá tour đã thay đổi/);
  assert.equal((await SalesQuote.findById(quote.id)).status, "accepted");
  assert.equal((await Tour.findById(tour.id)).stockAdult, 2);
  assert.equal(await Order.countDocuments({ bookingRequestKey: "sales-quote:" + quote.id }), 0);
});
test("Sales Pipeline kiểm tra báo giá và lọc pipeline theo nhân viên, nguồn, từ khóa, phân trang", async () => {
  const path = "operations/pipeline";
  const lead = (await admin("post", path).send({
    phone: "0907654333",
    name: "Khách kiểm tra pipeline",
    source: "phone",
    destinations: "Hà Giang",
    partySize: 3,
    notes: "Cần kiểm tra nhóm đông",
    estimatedValue: 3600000,
    followUpAt: null,
    ownerId: ""
  }).expect(200)).body.data.lead;
  const invalidTour = new mongoose.Types.ObjectId().toString();
  const invalidDeparture = new mongoose.Types.ObjectId().toString();
  const invalidLocation = new mongoose.Types.ObjectId().toString();
  const quoteBody = { tourId: tour.id, departureId: "", locationFrom: city.id, guests: 1, note: "" };
  assert.equal((await admin("post", path + "/" + lead.id + "/quotes").send({ ...quoteBody, tourId: invalidTour })).status, 409);
  assert.equal((await admin("post", path + "/" + lead.id + "/quotes").send({ ...quoteBody, departureId: invalidDeparture })).status, 409);
  assert.equal((await admin("post", path + "/" + lead.id + "/quotes").send({ ...quoteBody, locationFrom: invalidLocation })).status, 409);
  assert.equal((await admin("post", path + "/" + lead.id + "/quotes").send({ ...quoteBody, guests: 3 })).status, 409);

  const unassigned = (await admin("get", path).query({ source: "phone", owner: "unassigned", keyword: "pipeline" }).expect(200)).body.data;
  assert.equal(unassigned.pagination.total, 1);
  assert.equal(unassigned.items[0].id, lead.id);
  assert.equal((await admin("get", path).query({ owner: "invalid" })).status, 400);
  await Customer.insertMany(Array.from({ length: 101 }, (_, index) => ({
    phone: "092" + String(index).padStart(7, "0"),
    name: "Khách phân trang " + index,
    source: "form",
    pipelineStage: "lead",
    version: 0
  })));
  const secondPage = (await admin("get", path).query({ source: "form", page: 2 }).expect(200)).body.data;
  assert.equal(secondPage.pagination.total, 101);
  assert.equal(secondPage.pagination.pageCount, 2);
  assert.equal(secondPage.items.length, 1);
});
test("Hàng đợi lịch gọi lọc dữ liệu mẫu, phân trang và ghi nhận kết quả an toàn", async () => {
  const now = Date.now();
  const dueAt = new Date(now - 60 * 60 * 1000);
  const futureAt = new Date(now + 2 * 24 * 60 * 60 * 1000);
  const duePhone = "0900000888";
  const demoPhone = "0900000891";
  await Customer.create({
    phone: duePhone,
    name: "Khách cần gọi lại",
    followUpStatus: "pending",
    followUpAt: dueAt,
    version: 0
  });
  await Customer.create({
    phone: "0900000889",
    name: "Khách có lịch sắp tới",
    followUpStatus: "pending",
    followUpAt: futureAt
  });
  await Customer.create({
    phone: "0900000890",
    name: "Khách đã liên hệ",
    followUpStatus: "done",
    followUpAt: dueAt
  });
  await Customer.create({
    phone: demoPhone,
    name: "Lịch mẫu không tính KPI",
    followUpStatus: "pending",
    followUpAt: dueAt,
    isDemo: true
  });
  await Customer.insertMany(Array.from({ length: 21 }, (_, index) => ({
    phone: "091" + String(index).padStart(7, "0"),
    name: "Khách phân trang " + index,
    followUpStatus: "pending",
    followUpAt: dueAt
  })));

  const path = "/api/v1/admin/operations/followups";
  await request(app).get(path).expect(401);
  const viewerRole = await Role.create({
    name: "Viewer without operations permission",
    permissions: ["dashboard-view"]
  });
  const viewer = await Account.create({
    fullName: "Người chỉ xem dashboard",
    email: "followup-viewer@example.com",
    password: await bcrypt.hash("Followup123!", 4),
    status: "active",
    role: viewerRole.id
  });
  await request(app).get(path).set("Cookie", token(viewer)).expect(403);

  const firstPage = (await admin("get", "operations/followups")
    .query({ status: "due", page: 1 })).body.data;
  assert.equal(firstPage.pagination.total, 22);
  assert.equal(firstPage.pagination.pageCount, 2);
  assert.equal(firstPage.items.length, 20);
  assert.equal(firstPage.counts.due, 22);
  assert.equal(firstPage.counts.upcoming, 1);
  assert.equal(firstPage.counts.done, 1);
  assert.equal(firstPage.items.some(item => item.phone === demoPhone), false);
  const overview = (await admin("get", "operations/list")).body.data.customerPipeline;
  assert.equal(overview.dueFollowUps, 22);
  assert.equal(overview.counts.lead, 24);
  const samples = (await admin("get", "operations/followups")
    .query({ status: "due", includeDemo: "1", page: 1 })).body.data;
  assert.equal(samples.pagination.total, 23);
  assert.equal(samples.items.find(item => item.phone === demoPhone).isDemo, true);
  assert.equal((await admin("patch", "operations/followups/" + demoPhone)
    .send({ action: "complete", version: 0 })).status, 404);
  const secondPage = (await admin("get", "operations/followups")
    .query({ status: "due", page: 2 })).body.data;
  assert.equal(secondPage.items.length, 2);

  const searched = (await admin("get", "operations/followups")
    .query({ status: "due", keyword: "Khách cần gọi lại" })).body.data;
  assert.equal(searched.pagination.total, 1);
  assert.equal(searched.items[0].phone, duePhone);

  const completePath = "operations/followups/" + duePhone;
  const completed = await admin("patch", completePath)
    .send({ action: "complete", version: 0 });
  assert.equal(completed.status, 200);
  assert.equal(completed.body.data.customer.followUpStatus, "done");
  assert.equal(completed.body.data.customer.version, 1);
  assert.ok(completed.body.data.customer.lastContactAt);
  assert.equal((await admin("patch", completePath)
    .send({ action: "complete", version: 0 })).status, 409);
  assert.equal((await admin("patch", completePath)
    .send({ action: "reschedule", followUpAt: dueAt.toISOString(), version: 1 })).status, 400);

  const rescheduled = await admin("patch", completePath)
    .send({ action: "reschedule", followUpAt: futureAt.toISOString(), version: 1 });
  assert.equal(rescheduled.status, 200);
  assert.equal(rescheduled.body.data.customer.followUpStatus, "pending");
  assert.equal(rescheduled.body.data.customer.version, 2);
  const Audit = require("../models/operations.model").Audit;
  assert.equal(await Audit.countDocuments({
    entityId: duePhone,
    action: { $in: ["customer.followup.completed", "customer.followup.rescheduled"] }
  }), 2);
});
test("Đoàn khách không vượt số lượng đã đặt", async () => {
  await placeOrder(payload());
  const order = await Order.findOne();
  const passenger = { name: "Nguyễn An", type: "adult", pickup: "" };
  assert.equal((await admin("put", "operations/manifest/" + order.id).send({ passengers: [passenger, passenger] })).status, 400);
  assert.equal((await admin("put", "operations/manifest/" + order.id).send({ passengers: [passenger] })).status, 200);
  const saved = await Passenger.findOne();
  assert.equal(saved.passengers.length, 1);
  assert.equal(saved.passengers[0].tourId, tour.id);
  assert.equal(saved.passengers[0].departureId, "");
  await Passenger.updateOne({ orderId: order.id }, {
    $unset: { "passengers.0.tourId": 1, "passengers.0.departureId": 1 }
  });
  const legacy = await admin("get", "operations/manifest/" + order.id);
  assert.equal(legacy.status, 200);
  assert.equal(legacy.body.data.passengers[0].tourId, tour.id);
  assert.equal(legacy.body.data.passengers[0].departureId, "");
});
test("Danh sách đoàn phân đúng từng tour và lịch khởi hành, giới hạn theo từng lịch", async () => {
  const demo = require("../fixtures/departure-manifest-demo").buildDepartureManifestDemo();
  const order = await Order.create({ ...demo.order, code: "TEST-MANIFEST-DEPARTURES" });
  const manifestPath = "operations/manifest/" + order.id;
  const correctPassengers = demo.passengers;

  const missingSchedule = await admin("put", manifestPath).send({
    passengers: [{ name: "Nguyễn Minh Anh", type: "adult", pickup: "Nhà hát Lớn" }]
  });
  assert.equal(missingSchedule.status, 400);
  assert.equal(await Passenger.countDocuments({ orderId: order.id }), 0);

  const wrongTour = await admin("put", manifestPath).send({
    passengers: [{
      ...correctPassengers[0],
      tourId: "tour-khong-co-trong-don"
    }]
  });
  assert.equal(wrongTour.status, 400);
  assert.equal(await Passenger.countDocuments({ orderId: order.id }), 0);

  const tooManyOnDeparture = await admin("put", manifestPath).send({
    passengers: [
      ...correctPassengers,
      { ...correctPassengers[3], name: "Phạm Quốc Việt" }
    ]
  });
  assert.equal(tooManyOnDeparture.status, 400);
  assert.equal(await Passenger.countDocuments({ orderId: order.id }), 0);

  const saved = await admin("put", manifestPath).send({ passengers: correctPassengers });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.data.assignments.length, 2);
  assert.equal(saved.body.data.passengers.length, 4);

  const loaded = await admin("get", manifestPath);
  assert.equal(loaded.status, 200);
  assert.equal(loaded.body.data.assignments.length, 2);
  assert.deepEqual(
    loaded.body.data.passengers.map(person => [person.tourId, person.departureId]),
    correctPassengers.map(person => [person.tourId, person.departureId])
  );
  const haLong = loaded.body.data.assignments.find(item => item.tourId === "demo-tour-ha-long");
  const saPa = loaded.body.data.assignments.find(item => item.tourId === "demo-tour-sa-pa");
  assert.deepEqual([haLong.adult, haLong.children, haLong.baby], [2, 1, 0]);
  assert.deepEqual([saPa.adult, saPa.children, saPa.baby], [1, 0, 0]);
});
test("Chia phòng theo lịch kiểm tra khách, sức chứa, khách sạn và phiên bản đồng thời", async () => {
  const demo = require("../fixtures/departure-manifest-demo").buildDepartureManifestDemo();
  const order = await Order.create({ ...demo.order, code: "TEST-ROOMING-DEPARTURE" });
  const savedManifest = await admin("put", "operations/manifest/" + order.id).send({ passengers: demo.passengers });
  assert.equal(savedManifest.status, 200);
  const guests = savedManifest.body.data.passengers;
  const departureId = demo.order.items[0].departureId;
  const departures = await admin("get", "operations/rooming");
  assert.equal(departures.status, 200);
  assert.ok(departures.body.data.departures.some(row => row.departureId === departureId));

  const hotel = await Partner.create({ type: "hotel", name: "Khách sạn Mây Xanh Demo", status: "active", isDemo: true });
  const hotelAssignment = await PartnerAssignment.create({
    tourId: demo.order.items[0].tourId,
    departureId,
    partnerId: hotel.id,
    service: "Phòng nghỉ",
    serviceDate: new Date(demo.order.items[0].departureDate),
    status: "confirmed",
    isDemo: true
  });
  const loaded = await admin("get", "operations/rooming/" + departureId);
  assert.equal(loaded.status, 200);
  assert.equal(loaded.body.data.guests.length, 3);
  assert.equal(loaded.body.data.hotels[0].id, hotelAssignment.id);
  const firstGuests = guests.slice(0, 2).map(person => ({ orderId: order.id, personId: person.personId }));
  const tooSmall = await admin("put", "operations/rooming/" + departureId).send({
    version: 0,
    hotelAssignmentId: hotelAssignment.id,
    rooms: [{ code: "101", roomType: "twin", capacity: 1, notes: "", guests: firstGuests }]
  });
  assert.equal(tooSmall.status, 400);
  assert.equal(await RoomingList.countDocuments({ departureId }), 0);

  const outsideGuest = guests.find(person => person.departureId !== departureId);
  assert.ok(outsideGuest);
  const wrongDeparture = await admin("put", "operations/rooming/" + departureId).send({
    version: 0,
    rooms: [{ code: "101", roomType: "triple", capacity: 3, notes: "", guests: [...firstGuests, { orderId: order.id, personId: outsideGuest.personId }] }]
  });
  assert.equal(wrongDeparture.status, 400);

  const duplicated = await admin("put", "operations/rooming/" + departureId).send({
    version: 0,
    rooms: [
      { code: "101", roomType: "twin", capacity: 2, notes: "", guests: [firstGuests[0]] },
      { code: "102", roomType: "twin", capacity: 2, notes: "", guests: [firstGuests[0]] }
    ]
  });
  assert.equal(duplicated.status, 400);

  const saved = await admin("put", "operations/rooming/" + departureId).send({
    version: 0,
    hotelAssignmentId: hotelAssignment.id,
    rooms: [{ code: "101", roomType: "twin", capacity: 2, notes: "Tầng thấp", guests: firstGuests }]
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.data.version, 1);
  assert.equal((await admin("get", "operations/rooming/" + departureId)).body.data.guests.filter(person => person.roomCode === "101").length, 2);
  assert.equal((await admin("put", "operations/rooming/" + departureId).send({ version: 0, rooms: [] })).status, 409);

  const assignedPersonId = firstGuests[0].personId;
  const removal = await admin("put", "operations/manifest/" + order.id).send({
    passengers: guests.filter(person => person.personId !== assignedPersonId)
  });
  assert.equal(removal.status, 409);
  await admin("put", "operations/rooming/" + departureId).send({
    version: 1,
    hotelAssignmentId: hotelAssignment.id,
    rooms: [{ code: "101", roomType: "twin", capacity: 2, notes: "Tầng thấp", guests: [firstGuests[1]] }]
  }).expect(200);
  assert.equal((await admin("put", "operations/manifest/" + order.id).send({
    passengers: guests.filter(person => person.personId !== assignedPersonId)
  })).status, 200);
});
test("Hoàn tiền dựa trên số thực thu của đơn đã hủy và cần mã đối soát", async () => {
  await placeOrder(payload());
  const order = await Order.findOne();
  const body = { orderId: order.id, amount: 600001, reason: "Khách hủy" };
  assert.equal((await admin("post", "operations/refund").send(body)).status, 400);
  await Order.updateOne({ _id: order.id }, { status: "cancel", paymentStatus: "unpaid", paidAmount: 600000 });
  assert.equal((await admin("post", "operations/refund").send(body)).status, 400);
  body.amount = 600000;
  assert.equal((await admin("post", "operations/refund").send(body)).status, 200);
  assert.equal((await admin("post", "operations/refund").send(body)).status, 409);
  const refund = await Refund.findOne();
  assert.equal((await admin("patch", "operations/refund/" + refund.id).send({ status: "completed", reference: "R1" })).status, 409);
  assert.equal((await admin("patch", "operations/refund/" + refund.id).send({ status: "approved", note: "Đã kiểm tra hồ sơ" })).status, 200);
  assert.equal((await Refund.findById(refund.id)).note, "Đã kiểm tra hồ sơ");
  assert.equal((await admin("patch", "operations/refund/" + refund.id).send({ status: "completed" })).status, 400);
  assert.equal((await admin("patch", "operations/refund/" + refund.id).send({ status: "completed", reference: "R1" })).status, 200);
  assert.ok(await Audit.countDocuments() >= 3);
});
test("Điểm tham quan kiểm tra tọa độ và báo cáo có quyền", async () => {
  assert.equal((await admin("put", "operations/tour-stops/" + tour.id).send({ stops: [{ name: "Điểm đi", lat: 100, lng: 10 }] })).status, 400);
  assert.equal((await admin("put", "operations/tour-stops/" + tour.id).send({ stops: [{ name: "Hà Nội", lat: 21, lng: 105 }] })).status, 200);
  assert.equal((await Tour.findById(tour.id)).stops.length, 1);
  assert.equal((await admin("get", "operations/metrics")).status, 200);
  assert.notEqual((await request(app).get("/api/v1/admin/operations/list")).status, 200);
});
test("Khám phá chỉ trả tour hiển thị và giữ thứ tự yêu thích", async () => {
  const response = await request(app).get("/api/v1/discovery?ids=" + tour.id);
  assert.equal(response.status, 200);
  assert.equal(response.body.data.tours[0].id, tour.id);
});

test("Đơn cũ đang giữ chỗ chặn chuyển lịch, đơn đã kết thúc không chặn", async () => {
  await placeOrder(payload()).expect(200);
  const order = await Order.findOne();
  assert.equal((await admin("post", "departure/create").send(departure())).status, 400);
  assert.notEqual((await Tour.findById(tour.id)).managedDepartures, true);
  await Order.updateOne({ _id: order.id }, { status: "done", paymentStatus: "paid" });
  assert.equal((await admin("post", "departure/create").send(departure())).status, 200);
});
test("Hai lịch cùng tour không dùng chung tồn và không cho bán lịch tạm dừng", async () => {
  await admin("post", "departure/create").send(departure()).expect(200);
  const first = await Departure.findOne();
  const next = { ...departure(), departureDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10), status: "inactive" };
  await admin("post", "departure/create").send(next).expect(200);
  const second = await Departure.findOne({ status: "inactive" });
  const body = payload();
  body.items[0].departureId = second.id;
  await placeOrder(body).expect(400);
  body.items[0].departureId = first.id;
  await placeOrder(body).expect(200);
  assert.equal((await Departure.findById(first.id)).stockAdult, 1);
  assert.equal((await Departure.findById(second.id)).stockAdult, 2);
});
