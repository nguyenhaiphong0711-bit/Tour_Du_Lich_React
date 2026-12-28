const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

process.env.JWT_SECRET = "admin-role-permissions-test-secret-at-least-32-characters";
const app = require("../src/app").createApp();
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const { Audit } = require("../models/operations.model");

let mongo;
let dbPath;
let operator;
let operatorRole;

const cookieFor = account => "token=" + jwt.sign({
  id: account.id,
  email: account.email,
  tokenVersion: account.tokenVersion || 0,
  purpose: "login"
}, process.env.JWT_SECRET);

before(async () => {
  dbPath = fs.mkdtempSync(path.join(process.cwd(), ".test-admin-role-permissions-"));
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
  operatorRole = await Role.create({
    name: "Quản trị cài đặt",
    permissions: ["setting-manage"]
  });
  operator = await Account.create({
    fullName: "Người quản trị",
    email: "operator@example.com",
    password: "hashed-operator-password",
    status: "active",
    role: operatorRole.id
  });
});

test("Vai trò chuẩn hóa tên/quyền, chặn quyền sai hoặc trùng, và ghi snapshot", async () => {
  const created = await request(app)
    .post("/api/v1/admin/setting/role/create")
    .set("Cookie", cookieFor(operator))
    .send({ name: "  Nhân viên đặt tour  ", description: " Theo dõi đơn ", permissions: ["tour-view"] })
    .expect(200);
  assert.equal(created.body.code, "success");
  const role = await Role.findOne({ name: "Nhân viên đặt tour" });
  assert.equal(role.description, "Theo dõi đơn");
  assert.deepEqual(role.permissions, ["tour-view"]);
  const roleMember = await Account.create({
    fullName: "Nhân viên đặt tour",
    email: "role-member@example.com",
    password: "hashed-member-password",
    status: "active",
    role: role.id
  });
  const oldPermissions = await request(app)
    .get("/api/v1/admin/auth/me")
    .set("Cookie", cookieFor(roleMember))
    .expect(200);
  assert.deepEqual(oldPermissions.body.data.permissions, ["tour-view"]);
  const roleList = await request(app)
    .get("/api/v1/admin/setting/role/list")
    .set("Cookie", cookieFor(operator))
    .expect(200);
  assert.equal(
    roleList.body.data.roleList.find(item => item.id === role.id).assignedAccountCount,
    1
  );
  const createAudit = await Audit.findOne({ action: "role.created", entityId: role.id }).lean();
  assert.equal(createAudit.actor, operator.id);
  assert.deepEqual(createAudit.after.permissions, ["tour-view"]);

  await request(app)
    .post("/api/v1/admin/setting/role/create")
    .set("Cookie", cookieFor(operator))
    .send({ name: "  ", description: "", permissions: [] })
    .expect(400);
  await request(app)
    .post("/api/v1/admin/setting/role/create")
    .set("Cookie", cookieFor(operator))
    .send({ name: "Nhân viên đặt tour", description: "", permissions: ["tour-view"] })
    .expect(409);
  await request(app)
    .post("/api/v1/admin/setting/role/create")
    .set("Cookie", cookieFor(operator))
    .send({ name: "Quyền lặp", description: "", permissions: ["tour-view", "tour-view"] })
    .expect(400);
  await request(app)
    .post("/api/v1/admin/setting/role/create")
    .set("Cookie", cookieFor(operator))
    .send({ name: "Quyền lạ", description: "", permissions: ["root-access"] })
    .expect(400);

  const updated = await request(app)
    .patch("/api/v1/admin/setting/role/edit/" + role.id)
    .set("Cookie", cookieFor(operator))
    .send({ name: "Nhân viên đặt tour", description: "", permissions: ["tour-view", "order-view"] })
    .expect(200);
  assert.equal(updated.body.code, "success");
  const updateAudit = await Audit.findOne({ action: "role.updated", entityId: role.id }).lean();
  assert.deepEqual(updateAudit.before.permissions, ["tour-view"]);
  assert.deepEqual(updateAudit.after.permissions, ["tour-view", "order-view"]);
  assert.deepEqual(updateAudit.changedFields, ["permissions", "hasDescription", "descriptionUpdated"]);
  assert.equal(updateAudit.before.description, undefined);
  assert.equal(updateAudit.after.description, undefined);
  const currentPermissions = await request(app)
    .get("/api/v1/admin/auth/me")
    .set("Cookie", cookieFor(roleMember))
    .expect(200);
  assert.deepEqual(currentPermissions.body.data.permissions, ["tour-view", "order-view"]);
});

test("Vai trò không thể tự gỡ quyền cài đặt hoặc xóa khi còn được tài khoản gán", async () => {
  const selfUpdate = await request(app)
    .patch("/api/v1/admin/setting/role/edit/" + operatorRole.id)
    .set("Cookie", cookieFor(operator))
    .send({ name: operatorRole.name, description: "", permissions: [] })
    .expect(400);
  assert.match(selfUpdate.body.message, /tự gỡ quyền quản lý cài đặt/i);
  assert.deepEqual((await Role.findById(operatorRole.id)).permissions, ["setting-manage"]);

  await Account.create({
    fullName: "Tài khoản tạm dừng",
    email: "inactive@example.com",
    password: "hashed-password",
    status: "inactive",
    role: operatorRole.id
  });
  await request(app)
    .patch("/api/v1/admin/setting/role/delete/" + operatorRole.id)
    .set("Cookie", cookieFor(operator))
    .send({})
    .expect(400);
  assert.equal((await Role.findById(operatorRole.id)).deleted, false);
  assert.equal(await Audit.countDocuments({ action: "role.deleted" }), 0);

  const unused = await Role.create({ name: "Vai trò trống", permissions: [] });
  await request(app)
    .patch("/api/v1/admin/setting/role/delete/" + unused.id)
    .set("Cookie", cookieFor(operator))
    .send({})
    .expect(200);
  assert.equal((await Role.findById(unused.id)).deleted, true);
  assert.equal(await Audit.countDocuments({ action: "role.deleted", entityId: unused.id }), 1);
});

test("Tạo/sửa/xóa tài khoản ghi audit an toàn và thu hồi token cũ", async () => {
  const create = await request(app)
    .post("/api/v1/admin/setting/account-admin/create")
    .set("Cookie", cookieFor(operator))
    .send({
      fullName: "  Nhân viên mới  ",
      email: "NEW-STAFF@EXAMPLE.COM",
      phone: "0900000000",
      role: operatorRole.id,
      positionCompany: "Điều hành",
      status: "active",
      password: "StaffPassword123!"
    })
    .expect(200);
  assert.equal(create.body.code, "success");
  const staff = await Account.findOne({ email: "new-staff@example.com" });
  assert.equal(staff.fullName, "Nhân viên mới");
  const createAudit = await Audit.findOne({ action: "account-admin.created", entityId: staff.id }).lean();
  assert.ok(createAudit);
  assert.doesNotMatch(JSON.stringify(createAudit), /email|phone|password|StaffPassword123!/i);
  await request(app)
    .post("/api/v1/admin/setting/account-admin/create")
    .set("Cookie", cookieFor(operator))
    .send({
      fullName: "Tài khoản trùng",
      email: "NEW-STAFF@EXAMPLE.COM",
      phone: "",
      role: operatorRole.id,
      positionCompany: "",
      status: "active",
      password: "AnotherPassword123!"
    })
    .expect(409);
  await request(app)
    .post("/api/v1/admin/setting/account-admin/create")
    .set("Cookie", cookieFor(operator))
    .send({
      fullName: "Vai trò cũ",
      email: "unknown-role@example.com",
      phone: "",
      role: "aaaaaaaaaaaaaaaaaaaaaaaa",
      positionCompany: "",
      status: "active",
      password: "AnotherPassword123!"
    })
    .expect(400);

  const selfLock = await request(app)
    .patch("/api/v1/admin/setting/account-admin/edit/" + operator.id)
    .set("Cookie", cookieFor(operator))
    .send({
      fullName: operator.fullName,
      email: operator.email,
      phone: "",
      role: operatorRole.id,
      positionCompany: "",
      status: "inactive",
      password: ""
    })
    .expect(400);
  assert.match(selfLock.body.message, /không thể tự khóa/i);
  assert.equal((await Account.findById(operator.id)).tokenVersion, 0);

  const staleCookie = cookieFor(staff);
  await request(app)
    .patch("/api/v1/admin/setting/account-admin/edit/" + staff.id)
    .set("Cookie", cookieFor(operator))
    .send({
      fullName: "Nhân viên mới",
      email: "UPDATED-STAFF@EXAMPLE.COM",
      phone: staff.phone,
      role: staff.role,
      positionCompany: staff.positionCompany,
      status: "active",
      password: "ChangedPassword123!"
    })
    .expect(200);
  const saved = await Account.findById(staff.id);
  assert.equal(saved.tokenVersion, 1);
  assert.equal(saved.email, "updated-staff@example.com");
  assert.notEqual(saved.password, staff.password);
  const passwordAudit = await Audit.findOne({ action: "account-admin.password-updated", entityId: staff.id }).lean();
  assert.ok(passwordAudit);
  assert.equal(passwordAudit.before.email, undefined);
  assert.equal(passwordAudit.after.email, undefined);
  assert.equal(passwordAudit.after.contactDetailsChanged, true);
  assert.equal(passwordAudit.before.phone, undefined);
  assert.equal(passwordAudit.after.phone, undefined);
  assert.doesNotMatch(JSON.stringify({ before: passwordAudit.before, after: passwordAudit.after }), /@|ChangedPassword123!/i);
  await request(app)
    .get("/api/v1/admin/auth/me")
    .set("Cookie", staleCookie)
    .expect(401);

  await request(app)
    .patch("/api/v1/admin/setting/account-admin/delete/" + staff.id)
    .set("Cookie", cookieFor(operator))
    .send({})
    .expect(200);
  assert.equal((await Account.findById(staff.id)).deleted, true);
  assert.equal(await Audit.countDocuments({ action: "account-admin.deleted", entityId: staff.id }), 1);
});

test("Quyền setting-manage bao trùm các route; quyền thiếu bị từ chối trước mutation", async () => {
  const viewerRole = await Role.create({ name: "Chỉ xem", permissions: ["tour-view"] });
  const viewer = await Account.create({
    fullName: "Người xem",
    email: "viewer@example.com",
    password: "hashed-viewer-password",
    status: "active",
    role: viewerRole.id
  });
  const response = await request(app)
    .post("/api/v1/admin/setting/role/create")
    .set("Cookie", cookieFor(viewer))
    .send({ name: "Bị chặn", description: "", permissions: [] })
    .expect(403);
  assert.equal(response.body.code, "error");
  assert.equal(await Role.countDocuments({ name: "Bị chặn" }), 0);
  assert.equal(await Audit.countDocuments({ action: /^role\./ }), 0);
});
