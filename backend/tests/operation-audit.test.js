const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

process.env.JWT_SECRET = "operation-audit-test-secret-with-more-than-32-characters";
const app = require("../src/app").createApp();
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const { Audit } = require("../models/operations.model");
const operations = require("../helpers/operations.helper");

let mongo;
let dbPath;
let operator;
let viewer;

const cookieFor = account => "token=" + jwt.sign({
  id: account.id,
  email: account.email,
  tokenVersion: 0,
  purpose: "login"
}, process.env.JWT_SECRET);

before(async () => {
  dbPath = fs.mkdtempSync(path.join(process.cwd(), ".test-operation-audit-"));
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
  const managerRole = await Role.create({ name: "Điều hành", permissions: ["operations-manage"] });
  const viewerRole = await Role.create({ name: "Nhân viên", permissions: [] });
  operator = await Account.create({
    fullName: "Quản trị viên", email: "operator@example.com", password: "hash",
    status: "active", role: managerRole.id
  });
  viewer = await Account.create({
    fullName: "Nhân viên", email: "viewer@example.com", password: "hash",
    status: "active", role: viewerRole.id
  });
});

test("Lưu snapshot thay đổi nhưng loại dữ liệu nhạy cảm", async () => {
  const row = await operations.auditChange({
    action: "coupon.updated",
    actor: operator.id,
    entityType: "coupon",
    entityId: "coupon-1",
    before: { percent: 10, email: "private@example.com", password: "secret", content: "private" },
    after: { percent: 15, email: "private@example.com", token: "secret", content: "private" }
  });
  assert.equal(row.actorType, "admin");
  assert.deepEqual(row.before, { percent: 10 });
  assert.deepEqual(row.after, { percent: 15 });
  assert.deepEqual(row.changedFields, ["percent"]);
});

test("API nhật ký phân trang, lọc theo loại và tìm kiếm, từ chối người không có quyền", async () => {
  await operations.auditChange({
    action: "tour.updated", actor: operator.id, entityType: "tour", entityId: "tour-1",
    before: { status: "inactive" }, after: { status: "active" }
  });
  await operations.auditChange({
    action: "banner.created", actor: operator.id, entityType: "banner", entityId: "banner-1",
    after: { title: "Mùa hè" }
  });

  const response = await request(app)
    .get("/api/v1/admin/operations/audit?entityType=tour&keyword=tour-1&page=1&limit=1")
    .set("Cookie", cookieFor(operator)).expect(200);
  assert.equal(response.body.data.total, 1);
  assert.equal(response.body.data.audits[0].entityType, "tour");
  assert.equal(response.body.data.audits[0].actorName, "Quản trị viên");
  assert.deepEqual(response.body.data.audits[0].changedFields, ["status"]);

  await request(app)
    .get("/api/v1/admin/operations/audit")
    .set("Cookie", cookieFor(viewer)).expect(403);
  await request(app)
    .get("/api/v1/admin/operations/audit?page=0")
    .set("Cookie", cookieFor(operator)).expect(400);
  assert.equal(await Audit.countDocuments({}), 2);
});
