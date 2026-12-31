const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
const app = require("../src/app").createApp();
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const Partner = require("../models/partner.model");
const Assignment = require("../models/partner-assignment.model");
const Evaluation = require("../models/partner-evaluation.model");

const adminPath = "/api/v1/admin/business/partner-evaluations";
const tokenFor = account => "token=" + jwt.sign({
  id: account.id,
  email: account.email,
  tokenVersion: account.tokenVersion || 0,
  purpose: "login"
}, process.env.JWT_SECRET);
const scoreBody = assignmentId => ({
  assignmentId,
  quality: 4,
  timeliness: 5,
  cooperation: 4,
  value: 3,
  note: "Nhà cung cấp phục vụ đúng thỏa thuận."
});

let mongo;
let dbPath;
let businessCookie;
let guideCookie;
let partner;
let guide;
let completedAssignment;

before(async () => {
  dbPath = require("node:fs").mkdtempSync(require("node:path").join(process.cwd(), ".partner-evaluation-db-"));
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
  if(dbPath) require("node:fs").rmSync(dbPath, { recursive: true, force: true });
});

beforeEach(async () => {
  await Promise.all(Object.values(mongoose.models).map(model => model.deleteMany({})));
  const businessRole = await Role.create({ name: "Kinh doanh", permissions: ["business-manage"] });
  const guideRole = await Role.create({ name: "Chỉ xem", permissions: ["operations-manage"] });
  const businessAccount = await Account.create({
    fullName: "Nhân viên kinh doanh",
    email: "business-evaluation@example.com",
    password: await bcrypt.hash("TestPassword123!", 4),
    status: "active",
    role: businessRole.id
  });
  const guideAccount = await Account.create({
    fullName: "Nhân viên điều hành",
    email: "operations-evaluation@example.com",
    password: await bcrypt.hash("TestPassword123!", 4),
    status: "active",
    role: guideRole.id
  });
  businessCookie = tokenFor(businessAccount);
  guideCookie = tokenFor(guideAccount);
  partner = await Partner.create({ type: "hotel", name: "Khách sạn Mẫu", status: "active" });
  guide = await Partner.create({ type: "guide", name: "Hướng dẫn viên Mẫu", status: "active" });
  completedAssignment = await Assignment.create({
    tourId: new mongoose.Types.ObjectId().toString(),
    departureId: "",
    partnerId: partner.id,
    service: "Lưu trú hai đêm",
    serviceDate: new Date("2026-12-20T00:00:00.000Z"),
    status: "completed"
  });
});

test("đánh giá nhà cung cấp yêu cầu đăng nhập và quyền kinh doanh", async () => {
  await request(app).get(adminPath).expect(401);
  await request(app).get(adminPath).set("Cookie", guideCookie).expect(403);
  const result = await request(app).get(adminPath).set("Cookie", businessCookie).expect(200);
  assert.deepEqual(result.body.data.items, []);
  assert.equal(result.body.data.availableAssignments.length, 1);
});

test("chỉ cho đánh giá phân công hoàn tất của nhà cung cấp, không phải hướng dẫn viên", async () => {
  const pending = await Assignment.create({
    tourId: new mongoose.Types.ObjectId().toString(),
    partnerId: partner.id,
    service: "Xe du lịch",
    serviceDate: new Date(),
    status: "confirmed"
  });
  await request(app).post(adminPath).set("Cookie", businessCookie)
    .send(scoreBody(pending.id)).expect(409);
  const guideAssignment = await Assignment.create({
    tourId: new mongoose.Types.ObjectId().toString(),
    partnerId: guide.id,
    service: "Hướng dẫn tour",
    serviceDate: new Date(),
    status: "completed"
  });
  await request(app).post(adminPath).set("Cookie", businessCookie)
    .send(scoreBody(guideAssignment.id)).expect(409);
  await request(app).post(adminPath).set("Cookie", businessCookie)
    .send({ ...scoreBody(completedAssignment.id), quality: 5.5 }).expect(400);
  await request(app).post(adminPath).set("Cookie", businessCookie)
    .send({ ...scoreBody(completedAssignment.id), partnerId: guide.id }).expect(400);
});

test("tạo đánh giá một lần, chống trùng đồng thời và lưu nhà cung cấp từ phân công", async () => {
  const created = await request(app).post(adminPath).set("Cookie", businessCookie)
    .send(scoreBody(completedAssignment.id)).expect(200);
  assert.equal(created.body.data.evaluation.partnerId, partner.id);
  assert.equal(created.body.data.evaluation.partnerName, partner.name);
  assert.equal(created.body.data.evaluation.averageRating, 4);
  await request(app).post(adminPath).set("Cookie", businessCookie)
    .send(scoreBody(completedAssignment.id)).expect(409);

  const second = await Assignment.create({
    tourId: new mongoose.Types.ObjectId().toString(),
    partnerId: partner.id,
    service: "Xe đưa đón",
    serviceDate: new Date("2026-12-21T00:00:00.000Z"),
    status: "completed"
  });
  const results = await Promise.all([
    request(app).post(adminPath).set("Cookie", businessCookie).send(scoreBody(second.id)),
    request(app).post(adminPath).set("Cookie", businessCookie).send(scoreBody(second.id))
  ]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  assert.equal(await Evaluation.countDocuments({ assignmentId: second.id }), 1);
});

test("cập nhật đánh giá dùng version và bảng điểm phản ánh dữ liệu đã lọc", async () => {
  const created = await request(app).post(adminPath).set("Cookie", businessCookie)
    .send(scoreBody(completedAssignment.id)).expect(200);
  const id = created.body.data.evaluation.id;
  const updateBody = { quality: 2, timeliness: 5, cooperation: 4, value: 3, note: "Cần cải thiện chất lượng phòng.", version: 0 };
  const updated = await request(app).patch(adminPath + "/" + id).set("Cookie", businessCookie)
    .send(updateBody).expect(200);
  assert.equal(updated.body.data.evaluation.quality, 2);
  assert.equal(updated.body.data.evaluation.version, 1);
  await request(app).patch(adminPath + "/" + id).set("Cookie", businessCookie)
    .send(updateBody).expect(409);
  const list = (await request(app).get(adminPath).set("Cookie", businessCookie).expect(200)).body.data;
  assert.equal(list.summary.total, 1);
  assert.equal(list.summary.averageRating, 3.5);
  assert.equal(list.partnerSummary[0].partnerId, partner.id);
  assert.equal(list.partnerSummary[0].averageRating, 3.5);
  assert.equal(list.availableAssignments.length, 0);
  const filtered = await request(app).get(adminPath + "?keyword=kh%C3%A1ch%20s%E1%BA%A1n")
    .set("Cookie", businessCookie).expect(200);
  assert.equal(filtered.body.data.total, 1);
  await Evaluation.updateOne({ _id: id }, { $set: { tourNameSnapshot: "Đảo Cát Bà" } });
  const tourFiltered = await request(app).get(adminPath + "?keyword=C%C3%A1t%20B%C3%A0")
    .set("Cookie", businessCookie).expect(200);
  assert.equal(tourFiltered.body.data.total, 1);
  const dateFiltered = await request(app).get(adminPath + "?from=2026-12-21&to=2026-12-31")
    .set("Cookie", businessCookie).expect(200);
  assert.equal(dateFiltered.body.data.total, 0);
  const invalidRange = await request(app).get(adminPath + "?from=2026-12-31&to=2026-12-01")
    .set("Cookie", businessCookie).expect(400);
  assert.match(invalidRange.body.message, /bắt đầu/);
});

test("production ẩn đánh giá demo và không cho đánh giá phân công demo", async () => {
  const previous = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    const demoPartner = await Partner.create({
      type: "vehicle", name: "Xe Demo", status: "active", isDemo: true
    });
    const demoAssignment = await Assignment.create({
      tourId: new mongoose.Types.ObjectId().toString(),
      partnerId: demoPartner.id,
      service: "Xe demo",
      serviceDate: new Date(),
      status: "completed",
      isDemo: true
    });
    const demoEvaluation = await Evaluation.create({
      assignmentId: demoAssignment.id,
      partnerId: demoPartner.id,
      partnerNameSnapshot: demoPartner.name,
      partnerTypeSnapshot: demoPartner.type,
      tourId: demoAssignment.tourId,
      tourNameSnapshot: "Tour demo",
      serviceSnapshot: demoAssignment.service,
      serviceDateSnapshot: demoAssignment.serviceDate,
      quality: 5,
      timeliness: 5,
      cooperation: 5,
      value: 5,
      note: "Đánh giá giả lập để kiểm tra ẩn dữ liệu.",
      evaluatedBy: "demo-seed",
      isDemo: true
    });
    const result = await request(app).post(adminPath).set("Cookie", businessCookie)
      .send(scoreBody(demoAssignment.id)).expect(409);
    assert.match(result.body.message, /demo/i);
    await request(app).patch(adminPath + "/" + demoEvaluation.id)
      .set("Cookie", businessCookie)
      .send({ quality: 4, timeliness: 5, cooperation: 5, value: 5, note: "Đổi điểm giả lập.", version: 0 })
      .expect(409);
    const list = await request(app).get(adminPath).set("Cookie", businessCookie).expect(200);
    assert.equal(list.body.data.partners.some(item => item.id === demoPartner.id), false);
    assert.equal(list.body.data.availableAssignments.some(item => item.id === demoAssignment.id), false);
    assert.equal(list.body.data.items.some(item => item.id === demoEvaluation.id), false);
  } finally {
    if(previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

test("fixture có tám đánh giá giả lập và không chứa thông tin khách hàng", () => {
  const { buildPartnerEvaluationDemo } = require("../fixtures/partner-evaluation-demo");
  const demo = buildPartnerEvaluationDemo();
  assert.equal(demo.partners.length, 4);
  assert.equal(demo.assignments.length, 8);
  assert.equal(demo.evaluations.length, 8);
  assert.equal(demo.assignments.every(item => item.serviceDate), true);
  assert.equal(demo.evaluations.every(item => [item.quality, item.timeliness, item.cooperation, item.value]
    .every(score => Number.isInteger(score) && score >= 1 && score <= 5)), true);
  assert.equal(JSON.stringify(demo).includes("customer"), false);
});
