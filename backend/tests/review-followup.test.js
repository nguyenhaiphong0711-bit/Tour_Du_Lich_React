const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const request = require("supertest");

process.env.JWT_SECRET = "review-test-secret-with-more-than-32-characters";
const originalUser = process.env.GMAIL_USER;
const originalPass = process.env.GMAIL_PASS;
process.env.GMAIL_USER = "review-test@example.com";
process.env.GMAIL_PASS = "review-test-password";

const app = require("../src/app").createApp();
const CustomerAccount = require("../models/customer-account.model");
const Order = require("../models/order.model");
const { Mail } = require("../models/operations.model");
const operations = require("../helpers/operations.helper");
const mail = require("../helpers/mail.helper");
const originalSend = mail.sendMail;
const customerAuth = require("../helpers/customer-auth.helper");

let mongo;
let dbPath;
let sendMailCalls;

before(async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  dbPath = fs.mkdtempSync(path.join(process.cwd(), ".review-followup-test-db-"));
  mongo = await MongoMemoryReplSet.create({
    instanceOpts: [{ dbPath }],
    replSet: { count: 1, args: ["--nounixsocket"] },
    binary: { version: "7.0.24" }
  });
  await mongoose.connect(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
});

after(async () => {
  mail.sendMail = originalSend;
  await mongoose.disconnect();
  if(mongo) await mongo.stop();
  if(dbPath) {
    require("node:fs").rmSync(dbPath, { recursive: true, force: true });
  }
  if(originalUser === undefined) delete process.env.GMAIL_USER;
  else process.env.GMAIL_USER = originalUser;
  if(originalPass === undefined) delete process.env.GMAIL_PASS;
  else process.env.GMAIL_PASS = originalPass;
});

beforeEach(async () => {
  await Promise.all(Object.values(mongoose.models).map(model => model.deleteMany({})));
  sendMailCalls = [];
  mail.sendMail = async (email, subject, content) => {
    sendMailCalls.push({ email, subject, content });
  };
});

const createCustomer = (email, reviewOptIn) =>
  CustomerAccount.create({
    email,
    fullName: "Khách kiểm thử",
    phone: "0901234567",
    reviewOptIn
  });

const createOrder = (customer, overrides = {}) => {
  const code = "REVIEW-" + new mongoose.Types.ObjectId().toString();
  return Order.create({
    code,
    customerId: customer.id,
    fullName: customer.fullName,
    phone: customer.phone,
    email: customer.email,
    items: [],
    total: 2000000,
    paymentMethod: "bank",
    paymentStatus: "paid",
    status: "done",
    deleted: false,
    ...overrides
  });
};

test("Khách có thể bật/tắt đồng ý nhận thư mời đánh giá", async () => {
  const customer = await createCustomer("preference@example.com", false);
  const cookie = "customer_token=" + customerAuth.sign(customer);

  const enabled = await request(app)
    .patch("/api/v1/customer/review-preference")
    .set("Cookie", cookie)
    .send({ enabled: true })
    .expect(200);
  assert.equal(enabled.body.data.reviewOptIn, true);
  assert.equal((await CustomerAccount.findById(customer.id)).reviewOptIn, true);

  const disabled = await request(app)
    .patch("/api/v1/customer/review-preference")
    .set("Cookie", cookie)
    .send({ enabled: false })
    .expect(200);
  assert.equal(disabled.body.data.reviewOptIn, false);
  assert.equal((await CustomerAccount.findById(customer.id)).reviewOptIn, false);

  await request(app)
    .patch("/api/v1/customer/review-preference")
    .send({ enabled: true })
    .expect(401);
  await request(app)
    .patch("/api/v1/customer/review-preference")
    .set("Cookie", cookie)
    .send({ enabled: "invalid" })
    .expect(400);
});

test("Chỉ mời khách đã đồng ý sau khi đơn hoàn thành và thanh toán đủ; chạy lại không gửi trùng", async () => {
  const optedIn = await createCustomer("opted-in@example.com", true);
  const optedOut = await createCustomer("opted-out@example.com", false);
  const unpaid = await createCustomer("unpaid@example.com", true);
  const unfinished = await createCustomer("unfinished@example.com", true);
  const deleted = await createCustomer("deleted@example.com", true);

  const eligibleOrder = await createOrder(optedIn);
  await createOrder(optedOut);
  await createOrder(unpaid, { paymentStatus: "unpaid" });
  await createOrder(unfinished, { status: "initial" });
  await createOrder(deleted, { deleted: true });

  await operations.processMail();
  const inviteKey = "review-followup:" + eligibleOrder.id;
  const invite = await Mail.findOne({ key: inviteKey });
  assert.ok(invite);
  assert.equal(invite.email, optedIn.email);
  assert.equal(invite.status, "sent");
  assert.equal(sendMailCalls.length, 1);
  assert.equal(sendMailCalls[0].email, optedIn.email);
  assert.match(sendMailCalls[0].subject, /Mời đánh giá chuyến đi/);

  await operations.processMail();
  assert.equal(await Mail.countDocuments({ key: inviteKey }), 1);
  assert.equal(sendMailCalls.length, 1);
  assert.equal(await Mail.countDocuments({ key: /^review-followup:/ }), 1);
});

test("Rút lại đồng ý trước khi gửi sẽ chặn thư mời đang nằm trong hàng đợi", async () => {
  const customer = await createCustomer("revoked@example.com", false);
  const order = await createOrder(customer);
  const key = "review-followup:" + order.id;
  await Mail.create({
    key,
    email: customer.email,
    subject: "Mời đánh giá chuyến đi",
    content: "Nội dung kiểm thử",
    status: "pending",
    nextAt: new Date(Date.now() - 1000)
  });

  await operations.processMail();

  const invite = await Mail.findOne({ key });
  assert.equal(invite.status, "failed");
  assert.equal(sendMailCalls.length, 0);
});
