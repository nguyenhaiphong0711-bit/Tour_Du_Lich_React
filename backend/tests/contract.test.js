const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "contract-test-secret-with-more-than-32-characters";

const app = require("../src/app").createApp();
const Order = require("../models/order.model");
const Contract = require("../models/tour-contract.model");
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const { Audit } = require("../models/operations.model");

let mongo;
let dbPath;
let administrator;
let contractCookie;
let order;

const cookieFor = account => "token=" + jwt.sign({
  id: account.id,
  email: account.email,
  tokenVersion: account.tokenVersion || 0,
  purpose: "login"
}, process.env.JWT_SECRET);

before(async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  dbPath = fs.mkdtempSync(path.join(process.cwd(), ".contract-test-db-"));
  mongo = await MongoMemoryReplSet.create({
    instanceOpts: [{ dbPath }],
    replSet: { count: 1, args: ["--nounixsocket"] },
    binary: { version: "7.0.24" }
  });
  await mongoose.connect(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
});

after(async () => {
  await mongoose.disconnect();
  if(mongo) await mongo.stop();
  if(dbPath) {
    require("node:fs").rmSync(dbPath, { recursive: true, force: true });
  }
});

beforeEach(async () => {
  await Promise.all([
    Contract.deleteMany({}),
    Order.deleteMany({}),
    Account.deleteMany({}),
    Role.deleteMany({}),
    Audit.deleteMany({})
  ]);
  const managerRole = await Role.create({
    name: "Quản lý hợp đồng",
    permissions: ["operations-manage"]
  });
  administrator = await Account.create({
    fullName: "Quản trị hợp đồng",
    email: "contract-admin@example.com",
    password: await bcrypt.hash("Admin123!", 4),
    status: "active",
    role: managerRole.id
  });
  contractCookie = cookieFor(administrator);
  order = await Order.create({
    code: "TOUR-CONTRACT-001",
    fullName: "Nguyễn Thị Khách",
    phone: "0901234567",
    items: [{
      tourId: new mongoose.Types.ObjectId().toString(),
      locationFrom: new mongoose.Types.ObjectId().toString(),
      quantityAdult: 2,
      quantityChildren: 1,
      quantityBaby: 0,
      name: "Khám phá miền Bắc",
      departureDate: new Date("2027-01-15T00:00:00.000Z")
    }],
    total: 4500000,
    paymentMethod: "bank",
    paymentStatus: "unpaid",
    status: "initial",
    deleted: false
  });
});

test("Tạo dự thảo chụp dữ liệu đơn, chốt một lần và giữ nguyên bản đã chốt", async () => {
  const created = await request(app)
    .post("/api/v1/admin/operations/contracts")
    .set("Cookie", contractCookie)
    .send({ orderId: order.id, terms: "Điều khoản hợp đồng ban đầu." })
    .expect(201);

  const contractId = created.body.data.id;
  assert.equal(created.body.data.status, "draft");
  assert.equal(created.body.data.code, "HD-" + order.code);
  assert.equal(created.body.data.customerName, order.fullName);
  assert.equal(created.body.data.total, order.total);
  assert.equal(created.body.data.items[0].guests, 3);

  await Order.updateOne({ _id: order.id }, {
    $set: { fullName: "Tên khách đã đổi", total: 1 }
  });
  const duplicate = await request(app)
    .post("/api/v1/admin/operations/contracts")
    .set("Cookie", contractCookie)
    .send({ orderId: order.id, terms: "Điều khoản thứ hai đủ độ dài." })
    .expect(409);
  assert.equal(duplicate.body.code, "error");

  const updated = await request(app)
    .patch("/api/v1/admin/operations/contracts/" + contractId)
    .set("Cookie", contractCookie)
    .send({ terms: "Điều khoản dự thảo đã được cập nhật." })
    .expect(200);
  assert.equal(updated.body.data.status, "draft");
  assert.equal(updated.body.data.customerName, "Nguyễn Thị Khách");
  assert.equal(updated.body.data.total, 4500000);

  const finalized = await request(app)
    .patch("/api/v1/admin/operations/contracts/" + contractId)
    .set("Cookie", contractCookie)
    .send({ terms: "Điều khoản cuối cùng đã được chốt.", finalize: true })
    .expect(200);
  assert.equal(finalized.body.data.status, "final");
  assert.ok(finalized.body.data.finalizedAt);

  const attemptedEdit = await request(app)
    .patch("/api/v1/admin/operations/contracts/" + contractId)
    .set("Cookie", contractCookie)
    .send({ terms: "Nội dung cố sửa sau khi chốt.", finalize: false })
    .expect(409);
  assert.equal(attemptedEdit.body.code, "error");
  const stored = await Contract.findById(contractId);
  assert.equal(stored.status, "final");
  assert.equal(stored.terms, "Điều khoản cuối cùng đã được chốt.");

  const pdf = await request(app)
    .get("/api/v1/admin/operations/contracts/" + contractId + "/pdf")
    .set("Cookie", contractCookie)
    .expect(200);
  assert.match(pdf.headers["content-type"], /application\/pdf/);
  assert.match(pdf.headers["content-disposition"], /attachment/);
  assert.ok(Buffer.isBuffer(pdf.body));
});

test("Từ chối dữ liệu đơn không hợp lệ, đơn hủy, ID sai và người không có quyền", async () => {
  await request(app)
    .post("/api/v1/admin/operations/contracts")
    .set("Cookie", contractCookie)
    .send({ orderId: "bad-id", terms: "Điều khoản hợp lệ độ dài." })
    .expect(400);

  await request(app)
    .post("/api/v1/admin/operations/contracts")
    .set("Cookie", contractCookie)
    .send({ orderId: order.id, terms: "ngắn" })
    .expect(400);

  const cancelled = await Order.create({
    code: "TOUR-CONTRACT-CANCELLED",
    fullName: "Khách đã hủy",
    phone: "0901234568",
    items: [],
    total: 1000,
    status: "cancel",
    paymentMethod: "bank"
  });
  await request(app)
    .post("/api/v1/admin/operations/contracts")
    .set("Cookie", contractCookie)
    .send({ orderId: cancelled.id, terms: "Không được tạo hợp đồng cho đơn hủy." })
    .expect(404);

  await request(app)
    .get("/api/v1/admin/operations/contracts/not-an-id/pdf")
    .set("Cookie", contractCookie)
    .expect(400);
  await request(app)
    .get("/api/v1/admin/operations/contracts")
    .expect(401);

  const viewerRole = await Role.create({ name: "Chỉ xem", permissions: [] });
  const viewer = await Account.create({
    fullName: "Người chỉ xem",
    email: "contract-viewer@example.com",
    password: await bcrypt.hash("Viewer123!", 4),
    status: "active",
    role: viewerRole.id
  });
  await request(app)
    .get("/api/v1/admin/operations/contracts")
    .set("Cookie", cookieFor(viewer))
    .expect(403);
  await request(app)
    .post("/api/v1/admin/operations/contracts")
    .set("Cookie", cookieFor(viewer))
    .send({ orderId: order.id, terms: "Không đủ quyền tạo hợp đồng." })
    .expect(403);
});
