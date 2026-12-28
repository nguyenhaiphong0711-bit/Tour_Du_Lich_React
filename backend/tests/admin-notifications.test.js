const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

process.env.JWT_SECRET = "admin-notification-test-secret-with-more-than-32-characters";
const app = require("../src/app").createApp();
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const Notification = require("../models/admin-notification.model");
const operations = require("../helpers/operations.helper");

let mongo;
let dbPath;
let operator;
let otherOperator;
let viewer;
const cookieFor = account => "token=" + jwt.sign({
  id: account.id,
  email: account.email,
  tokenVersion: 0,
  purpose: "login"
}, process.env.JWT_SECRET);

before(async () => {
  dbPath = fs.mkdtempSync(path.join(process.cwd(), ".test-admin-notifications-"));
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
  if(dbPath) fs.rmSync(dbPath, { recursive: true, force: true });
});

beforeEach(async () => {
  await Promise.all(Object.values(mongoose.models).map(model => model.deleteMany({})));
  const operationRole = await Role.create({
    name: "Điều hành",
    permissions: ["operations-manage"]
  });
  const viewerRole = await Role.create({ name: "Nhân viên thường", permissions: [] });
  operator = await Account.create({
    fullName: "Điều hành một", email: "operator-one@example.com", password: "hash",
    status: "active", role: operationRole.id
  });
  otherOperator = await Account.create({
    fullName: "Điều hành hai", email: "operator-two@example.com", password: "hash",
    status: "active", role: operationRole.id
  });
  viewer = await Account.create({
    fullName: "Nhân viên", email: "viewer@example.com", password: "hash",
    status: "active", role: viewerRole.id
  });
});

test("Lịch sử lưu theo người có quyền, chống trùng và không cho đọc chéo", async () => {
  const order = { id: "order-101", code: "OD101" };
  await operations.publish(app, "created", order);
  await operations.publish(app, "created", order);

  assert.equal(await Notification.countDocuments({}), 2);
  assert.equal(await Notification.countDocuments({ eventKey: "order-101:created" }), 2);
  const own = await request(app)
    .get("/api/v1/admin/operations/notifications")
    .set("Cookie", cookieFor(operator)).expect(200);
  assert.equal(own.body.data.notifications.length, 1);
  assert.equal(own.body.data.unreadCount, 1);
  assert.equal(own.body.data.notifications[0].orderCode, "OD101");

  const denied = await request(app)
    .get("/api/v1/admin/operations/notifications")
    .set("Cookie", cookieFor(viewer)).expect(403);
  assert.equal(denied.body.code, "error");

  const first = own.body.data.notifications[0];
  await request(app)
    .patch("/api/v1/admin/operations/notifications/" + first.id + "/read")
    .set("Cookie", cookieFor(otherOperator)).expect(404);
  await request(app)
    .patch("/api/v1/admin/operations/notifications/not-an-id/read")
    .set("Cookie", cookieFor(operator)).expect(400);
  await request(app)
    .patch("/api/v1/admin/operations/notifications/" + first.id + "/read")
    .set("Cookie", cookieFor(operator)).expect(200);
});

test("Bộ lọc phân trang và đánh dấu tất cả chỉ cập nhật tài khoản hiện tại", async () => {
  await operations.publish(app, "created", { id: "order-201", code: "OD201" });
  await operations.publish(app, "paid", { id: "order-202", code: "OD202" });
  const filtered = await request(app)
    .get("/api/v1/admin/operations/notifications?kind=paid&page=1&limit=1")
    .set("Cookie", cookieFor(operator)).expect(200);
  assert.equal(filtered.body.data.total, 1);
  assert.equal(filtered.body.data.notifications[0].kind, "paid");
  await request(app)
    .get("/api/v1/admin/operations/notifications?status=invalid")
    .set("Cookie", cookieFor(operator)).expect(400);

  const result = await request(app)
    .patch("/api/v1/admin/operations/notifications/read-all")
    .set("Cookie", cookieFor(operator)).expect(200);
  assert.equal(result.body.data.updatedCount, 2);
  assert.equal(await Notification.countDocuments({ recipientAccountId: operator.id, readAt: null }), 0);
  assert.equal(await Notification.countDocuments({ recipientAccountId: otherOperator.id, readAt: null }), 2);
});
