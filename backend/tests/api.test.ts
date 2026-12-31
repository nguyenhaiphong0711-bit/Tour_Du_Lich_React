import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../src/app";
import { publicData } from "../src/helpers/response";

const Tour = require("../models/tour.model");
const Category = require("../models/category.model");
const City = require("../models/city.model");
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const Customer = require("../models/customer-account.model");
const Order = require("../models/order.model");
const Review = require("../models/review.model");
const ReviewCareCase = require("../models/review-care-case.model");
const Complaint = require("../models/complaint.model");
const AdminNotification = require("../models/admin-notification.model");
const Mail = require("../models/operations.model").Mail;
const bcrypt = require("bcryptjs");
process.env.JWT_SECRET = "api-test-secret-with-at-least-32-characters";
process.env.CORS_ORIGINS = "http://localhost:3000";
const app = createApp();
let mongo: MongoMemoryReplSet;
let dbPath: string;
let tourId: string;
let cityId: string;
let cookie: string;

before(async () => {
  dbPath = await mkdtemp(path.join(process.cwd(), ".test-db-api-"));
  mongo = await MongoMemoryReplSet.create({ instanceOpts: [{ dbPath }], replSet: { count: 1, args: ["--nounixsocket"] }, binary: { version: "7.0.24" } });
  await mongoose.connect(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const category = await Category.create({ name: "Trong nước", status: "active", parent: "" });
  const city = await City.create({ name: "Hà Nội" });
  cityId = city.id;
  const tour = await Tour.create({ name: "Tour kiểm thử API", category: category.id, status: "active", locations: [city.id], departureDate: new Date(Date.now() + 86400000 * 5), priceAdult: 1000000, priceNewAdult: 900000, stockAdult: 2 });
  tourId = tour.id;
  const role = await Role.create({ name: "Người xem tour", permissions: ["tour-view"] });
  await Account.create({ fullName: "Quản trị kiểm thử", email: "api@example.com", password: await bcrypt.hash("Password@123", 10), status: "active", role: role.id });
});

after(async () => {
  await mongoose.disconnect();
  if(mongo) {
    await mongo.stop();
  }
  if(dbPath) {
    await rm(dbPath, { recursive: true, force: true });
  }
});

test("Trust proxy một hop trên Vercel không làm rate limit báo lỗi", async () => {
  const originalVercel = process.env.VERCEL;
  const originalTrustProxy = process.env.TRUST_PROXY;

  try {
    process.env.VERCEL = "1";
    delete process.env.TRUST_PROXY;
    const vercelApp = createApp();
    assert.equal(vercelApp.get("trust proxy"), 1);

    const errors: string[] = [];
    const originalConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args.map(String).join(" "));
    };
    try {
      await request(vercelApp)
        .post("/api/v1/admin/account/login")
        .set("Origin", "http://localhost:3000")
        .set("X-Forwarded-For", "203.0.113.10")
        .set("Forwarded", "for=203.0.113.10")
        .send({});
    } finally {
      console.error = originalConsoleError;
    }
    assert.equal(errors.some(message => message.includes("ERR_ERL_")), false);

    process.env.TRUST_PROXY = "2";
    assert.equal(createApp().get("trust proxy"), 2);

    delete process.env.VERCEL;
    delete process.env.TRUST_PROXY;
    assert.equal(createApp().get("trust proxy"), false);
  } finally {
    if(originalVercel === undefined) {
      delete process.env.VERCEL;
    } else {
      process.env.VERCEL = originalVercel;
    }
    if(originalTrustProxy === undefined) {
      delete process.env.TRUST_PROXY;
    } else {
      process.env.TRUST_PROXY = originalTrustProxy;
    }
  }
});

test("API trả JSON, giữ thuộc tính đã tính và không phát tán mật khẩu", async () => {
  const response = await request(app).get("/api/v1/").expect(200).expect("Content-Type", /json/);
  assert.equal(response.body.code, "success");
  assert.equal(response.body.data.tourListSection2[0].name, "Tour kiểm thử API");
  const detail = await request(app).get(`/api/v1/tour/detail/${response.body.data.tourListSection2[0].slug}`).expect(200);
  assert.ok(detail.body.data.tourDetail.canBook);
  assert.equal(detail.body.data.tourDetail.cityList[0].name, "Hà Nội");
  const serialized = publicData({ account: { password: "hash", tokenVersion: 2, email: "safe@example.com" }, nested: [{ otp: "secret" }] });
  assert.deepEqual(serialized, { account: { email: "safe@example.com" }, nested: [{}] });
});

test("Cookie đăng nhập dùng được qua API, quyền vẫn được kiểm tra", async () => {
  const login = await request(app).post("/api/v1/admin/account/login").set("Origin", "http://localhost:3000").send({ email: "api@example.com", password: "Password@123", rememberPassword: false }).expect(200);
  assert.equal(login.body.code, "success");
  const cookies = login.headers["set-cookie"] as unknown as string[];
  cookie = cookies[0].split(";")[0];
  assert.match(cookies[0], /HttpOnly/);
  const me = await request(app).get("/api/v1/admin/auth/me").set("Cookie", cookie).expect(200);
  assert.equal(me.body.data.account.email, "api@example.com");
  assert.equal(me.body.data.account.password, undefined);
  assert.equal(me.body.data.account.tokenVersion, undefined);
  await request(app).get("/api/v1/admin/tour/list").set("Cookie", cookie).expect(200);
  await request(app).get("/api/v1/admin/tour/create").set("Cookie", cookie).expect(403);
  await request(app).get("/api/v1/admin/tour/list").expect(401);
});

test("Chặn origin lạ; cho phép preflight frontend", async () => {
  await request(app).post("/api/v1/admin/account/logout").set("Origin", "https://example.invalid").send({}).expect(403);
  const response = await request(app).options("/api/v1/admin/account/login").set("Origin", "http://localhost:3000").set("Access-Control-Request-Method", "POST").expect(204);
  assert.equal(response.headers["access-control-allow-origin"], "http://localhost:3000");
  assert.equal(response.headers["access-control-allow-credentials"], "true");
});

test("Đặt tour qua API giữ cách tính giá và không bán vượt số chỗ", async () => {
  const body = { fullName: "Khách API", phone: "0901234567", paymentMethod: "money", note: "", items: [{ tourId, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }] };
  await request(app).post("/api/v1/order/create").send(body).expect(401);
  const customer = await Customer.create({ email: "booking-api@example.com", fullName: "Khách API", phone: body.phone });
  const customerCookie = "customer_token=" + require("../helpers/customer-auth.helper").sign(customer);
  const response = await request(app).post("/api/v1/order/create").set("Cookie", customerCookie).send(body).expect(200);
  assert.equal(response.body.code, "success");
  const order = await request(app).get("/api/v1/order/success").query({ orderCode: response.body.orderCode, phone: response.body.phone }).expect(200);
  assert.equal(order.body.data.orderDetail.total, 900000);
  assert.equal((await Tour.findById(tourId)).stockAdult, 1);
  const rejected = await request(app).post("/api/v1/order/create").set("Cookie", customerCookie).send({ ...body, items: [{ ...body.items[0], quantityAdult: 2 }] }).expect(400);
  assert.equal(rejected.body.code, "error");
  assert.equal((await Tour.findById(tourId)).stockAdult, 1);
});

test("Đánh giá xác thực yêu cầu đơn hoàn thành đã thanh toán và chỉ chủ đơn được sửa", async () => {
  const customer = await Customer.create({ email: "verified-review@example.com", fullName: "Khách đã mua" });
  const otherCustomer = await Customer.create({ email: "other-review@example.com", fullName: "Khách khác" });
  const careRole = await Role.create({ name: "Chăm sóc khách hàng", permissions: ["operations-manage"] });
  const careAccount = await Account.create({
    fullName: "Nhân viên chăm sóc",
    email: "review-care@example.com",
    password: await bcrypt.hash("Password@123", 10),
    status: "active",
    role: careRole.id
  });
  const customerCookie = "customer_token=" + require("../helpers/customer-auth.helper").sign(customer);
  const otherCustomerCookie = "customer_token=" + require("../helpers/customer-auth.helper").sign(otherCustomer);
  const tour = await Tour.findById(tourId);
  assert.ok(tour);

  const eligible = await Order.create({
    code: "VERIFIED-REVIEW-1",
    fullName: customer.fullName,
    phone: "0901111111",
    customerId: customer.id,
    status: "done",
    paymentStatus: "paid",
    total: 900000,
    items: [{ tourId, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0, departureDate: new Date("2026-12-20T00:00:00Z") }]
  });
  const unpaid = await Order.create({
    code: "VERIFIED-REVIEW-2",
    fullName: customer.fullName,
    phone: "0901111111",
    customerId: customer.id,
    status: "done",
    paymentStatus: "unpaid",
    items: [{ tourId, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }]
  });
  const unfinished = await Order.create({
    code: "VERIFIED-REVIEW-3",
    fullName: customer.fullName,
    phone: "0901111111",
    customerId: customer.id,
    status: "initial",
    paymentStatus: "paid",
    items: [{ tourId, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }]
  });
  const cancelled = await Order.create({
    code: "VERIFIED-REVIEW-4",
    fullName: customer.fullName,
    phone: "0901111111",
    customerId: customer.id,
    status: "cancel",
    paymentStatus: "paid",
    items: [{ tourId, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }]
  });
  const deleted = await Order.create({
    code: "VERIFIED-REVIEW-5",
    fullName: customer.fullName,
    phone: "0901111111",
    customerId: customer.id,
    status: "done",
    paymentStatus: "paid",
    deleted: true,
    items: [{ tourId, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }]
  });
  const anotherTour = await Tour.create({
    name: "Tour không thuộc đánh giá",
    category: tour.category,
    status: "active"
  });
  const wrongTour = await Order.create({
    code: "VERIFIED-REVIEW-6",
    fullName: customer.fullName,
    phone: "0901111111",
    customerId: customer.id,
    status: "done",
    paymentStatus: "paid",
    items: [{ tourId: anotherTour.id, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }]
  });

  await request(app).get(`/api/v1/customer/reviews/${tour.slug}/eligibility`).expect(401);
  const eligibility = await request(app)
    .get(`/api/v1/customer/reviews/${tour.slug}/eligibility`)
    .set("Cookie", customerCookie)
    .expect(200);
  assert.deepEqual(eligibility.body.data.orders.map((order: { id: string }) => order.id), [eligible.id]);
  assert.equal(eligibility.body.data.orders[0].code, eligible.code);

  for (const ineligibleOrder of [unpaid, unfinished, cancelled, deleted, wrongTour]) {
    await request(app)
      .post(`/api/v1/customer/reviews/${tour.slug}`)
      .set("Cookie", customerCookie)
      .send({ orderId: ineligibleOrder.id, content: "Đơn chưa đủ điều kiện", rating: 1 })
      .expect(403);
  }
  await request(app)
    .post(`/api/v1/customer/reviews/${tour.slug}`)
    .set("Cookie", otherCustomerCookie)
    .send({ orderId: eligible.id, content: "Không phải đơn của tôi", rating: 1 })
    .expect(403);

  const created = await request(app)
    .post(`/api/v1/customer/reviews/${tour.slug}`)
    .set("Cookie", customerCookie)
    .send({ orderId: eligible.id, content: "Lịch trình chưa được hỗ trợ như cam kết.", rating: 1 })
    .expect(201);
  const reviewId = created.body.data.review.id;
  assert.equal(created.body.data.review.verifiedPurchase, true);
  const careCase = await ReviewCareCase.findOne({ reviewId });
  assert.ok(careCase);
  assert.equal(careCase.triggerRating, 1);
  assert.equal(careCase.status, "new");
  assert.equal(careCase.priority, "urgent");
  assert.ok(careCase.dueAt.getTime() - Date.now() <= 24 * 60 * 60 * 1000);
  assert.equal(await AdminNotification.countDocuments({
    recipientAccountId: careAccount.id,
    reviewCareId: String(careCase.id),
    kind: "review_care"
  }), 1);
  await request(app)
    .post(`/api/v1/customer/reviews/${tour.slug}`)
    .set("Cookie", customerCookie)
    .send({ orderId: eligible.id, content: "Gửi trùng", rating: 4 })
    .expect(409);
  await request(app)
    .patch(`/api/v1/customer/reviews/${reviewId}`)
    .set("Cookie", otherCustomerCookie)
    .send({ content: "Sửa review người khác", rating: 1 })
    .expect(404);
  await request(app)
    .patch(`/api/v1/customer/reviews/${reviewId}`)
    .set("Cookie", customerCookie)
    .send({ content: "Đã cập nhật trải nghiệm tour.", rating: 4 })
    .expect(200);
  const refreshedCareCase = await ReviewCareCase.findOne({ reviewId });
  assert.equal(refreshedCareCase.reviewRating, 4);
  assert.equal(refreshedCareCase.triggerRating, 1);
  assert.equal(await ReviewCareCase.countDocuments({ reviewId }), 1);

  await request(app)
    .get("/api/v1/admin/review/care")
    .set("Cookie", cookie)
    .expect(403);
  await request(app)
    .post(`/api/v1/admin/review/care/${careCase.id}/complaint`)
    .set("Cookie", cookie)
    .send({ version: refreshedCareCase.version })
    .expect(403);
  const careLogin = await request(app).post("/api/v1/admin/account/login")
    .send({ email: careAccount.email, password: "Password@123", rememberPassword: false }).expect(200);
  const careCookie = (careLogin.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  const careList = await request(app).get("/api/v1/admin/review/care").set("Cookie", careCookie).expect(200);
  const listedCase = careList.body.data.cases.find((item: { reviewId: string }) => item.reviewId === reviewId);
  assert.ok(listedCase);
  const contact = await request(app).patch(`/api/v1/admin/review/care/${listedCase.id}`)
    .set("Cookie", careCookie)
    .send({
      contact: { channel: "phone", outcome: "callback", note: "Khách hẹn trao đổi lại ngày mai." },
      version: refreshedCareCase.version
    })
    .expect(200);
  assert.equal(contact.body.data.version, refreshedCareCase.version + 1);
  const afterContact = await ReviewCareCase.findById(listedCase.id);
  assert.equal(afterContact.history.at(-1).contactChannel, "phone");
  assert.equal(afterContact.history.at(-1).contactOutcome, "callback");
  const notificationHistory = await request(app)
    .get("/api/v1/admin/operations/notifications?kind=review_care")
    .set("Cookie", careCookie)
    .expect(200);
  assert.equal(notificationHistory.body.data.notifications.length, 1);
  assert.equal(notificationHistory.body.data.notifications[0].reviewCareId, listedCase.id);
  assert.equal(notificationHistory.body.data.notifications[0].reviewTarget, tour.name);
  const notices = await request(app).get("/api/v1/admin/operations/notices")
    .query({ since: new Date(Date.now() - 60000).toISOString() })
    .set("Cookie", careCookie)
    .expect(200);
  assert.ok(notices.body.data.notices.some((item: { kind: string; id: string }) => item.kind === "review_care" && item.id === listedCase.id));
  await request(app).patch(`/api/v1/admin/review/care/${listedCase.id}`)
    .set("Cookie", careCookie)
    .send({ status: "in_progress", priority: "high", assignedTo: careAccount.id, note: "Đã nhận hồ sơ.", version: contact.body.data.version })
    .expect(200);
  await request(app).patch(`/api/v1/admin/review/care/${listedCase.id}`)
    .set("Cookie", careCookie)
    .send({ status: "resolved", priority: "high", assignedTo: careAccount.id, note: "Đã gọi khách.", resolution: "Đã xử lý.", version: contact.body.data.version })
    .expect(409);
  await request(app).patch(`/api/v1/admin/review/care/${listedCase.id}`)
    .set("Cookie", careCookie)
    .send({ status: "resolved", priority: "high", assignedTo: careAccount.id, note: "", version: contact.body.data.version + 1 })
    .expect(400);
  const resolved = await request(app).patch(`/api/v1/admin/review/care/${listedCase.id}`)
    .set("Cookie", careCookie)
    .send({ status: "resolved", priority: "high", assignedTo: careAccount.id, note: "Đã gọi và hẹn hỗ trợ.", resolution: "Đã gọi khách, thống nhất phương án xử lý.", version: contact.body.data.version + 1 })
    .expect(200);
  const conversions = await Promise.all([
    request(app).post(`/api/v1/admin/review/care/${listedCase.id}/complaint`)
      .set("Cookie", careCookie)
      .send({ version: resolved.body.data.version }),
    request(app).post(`/api/v1/admin/review/care/${listedCase.id}/complaint`)
      .set("Cookie", careCookie)
      .send({ version: resolved.body.data.version })
  ]);
  assert.deepEqual(conversions.map(item => item.status).sort(), [200, 201]);
  assert.equal(conversions[0].body.data.complaintId, conversions[1].body.data.complaintId);
  const conversion = conversions.find(item => item.status === 201);
  assert.ok(conversion);
  const convertedComplaint = await Complaint.findOne({ sourceReviewCareId: listedCase.id });
  assert.ok(convertedComplaint);
  assert.match(convertedComplaint.content, /^Khách phản ánh qua đánh giá tour:/);
  assert.equal(await Complaint.countDocuments({ sourceReviewCareId: listedCase.id }), 1);
  assert.equal((await ReviewCareCase.findById(listedCase.id)).complaintId, conversion.body.data.complaintId);

  const publicList = await request(app).get(`/api/v1/reviews/tour/${tour.slug}`).expect(200);
  const verifiedReview = publicList.body.data.reviews.find((review: { id: string }) => review.id === reviewId);
  assert.equal(verifiedReview.verifiedPurchase, true);
  assert.equal(verifiedReview.content, "Đã cập nhật trải nghiệm tour.");
  assert.equal("verifiedOrderId" in verifiedReview, false);
  assert.equal("verifiedCustomerId" in verifiedReview, false);
  await request(app)
    .delete(`/api/v1/customer/reviews/${reviewId}`)
    .set("Cookie", otherCustomerCookie)
    .expect(404);
  await request(app)
    .delete(`/api/v1/customer/reviews/${reviewId}`)
    .set("Cookie", customerCookie)
    .expect(200);
  assert.equal(await Review.exists({ _id: reviewId }), null);
  assert.equal(await ReviewCareCase.findOne({ reviewId }).then((item: { status: string }) => item.status), "resolved");
});

test("Đánh giá ba sao được theo dõi và sửa thấp hơn nâng cùng hồ sơ lên chăm sóc", async () => {
  const customer = await Customer.create({ email: "review-watch@example.com", fullName: "Khách theo dõi" });
  const customerCookie = "customer_token=" + require("../helpers/customer-auth.helper").sign(customer);
  const tour = await Tour.findById(tourId);
  assert.ok(tour);
  const watchedOrder = await Order.create({
    code: "REVIEW-WATCH-1",
    fullName: customer.fullName,
    phone: "0904444444",
    customerId: customer.id,
    status: "done",
    paymentStatus: "paid",
    items: [{ tourId, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }]
  });
  const improvedOrder = await Order.create({
    code: "REVIEW-WATCH-2",
    fullName: customer.fullName,
    phone: "0904444444",
    customerId: customer.id,
    status: "done",
    paymentStatus: "paid",
    items: [{ tourId, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }]
  });
  const positiveOrder = await Order.create({
    code: "REVIEW-WATCH-3",
    fullName: customer.fullName,
    phone: "0904444444",
    customerId: customer.id,
    status: "done",
    paymentStatus: "paid",
    items: [{ tourId, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }]
  });

  const watched = await request(app)
    .post(`/api/v1/customer/reviews/${tour.slug}`)
    .set("Cookie", customerCookie)
    .send({ orderId: watchedOrder.id, content: "Trải nghiệm ở mức ổn.", rating: 3 })
    .expect(201);
  const watchCase = await ReviewCareCase.findOne({ reviewId: watched.body.data.review.id });
  assert.ok(watchCase);
  assert.equal(watchCase.status, "watch");
  assert.equal(watchCase.priority, "low");
  assert.equal(watchCase.dueAt, null);

  await request(app)
    .patch(`/api/v1/customer/reviews/${watched.body.data.review.id}`)
    .set("Cookie", customerCookie)
    .send({ content: "Khách sạn chưa đúng cam kết.", rating: 2 })
    .expect(200);
  const escalated = await ReviewCareCase.findOne({ reviewId: watched.body.data.review.id });
  assert.equal(await ReviewCareCase.countDocuments({ reviewId: watched.body.data.review.id }), 1);
  assert.equal(escalated.status, "new");
  assert.equal(escalated.triggerRating, 2);
  assert.equal(escalated.priority, "high");
  assert.ok(escalated.dueAt instanceof Date);
  assert.equal(escalated.history.at(-1).action, "watch_escalated_to_care");

  const improved = await request(app)
    .post(`/api/v1/customer/reviews/${tour.slug}`)
    .set("Cookie", customerCookie)
    .send({ orderId: improvedOrder.id, content: "Ba sao, cần theo dõi.", rating: 3 })
    .expect(201);
  await request(app)
    .patch(`/api/v1/customer/reviews/${improved.body.data.review.id}`)
    .set("Cookie", customerCookie)
    .send({ content: "Khách đã hài lòng sau hỗ trợ.", rating: 4 })
    .expect(200);
  const closedWatch = await ReviewCareCase.findOne({ reviewId: improved.body.data.review.id });
  assert.equal(closedWatch.status, "closed");
  assert.equal(closedWatch.dueAt, null);

  const positive = await request(app)
    .post(`/api/v1/customer/reviews/${tour.slug}`)
    .set("Cookie", customerCookie)
    .send({ orderId: positiveOrder.id, content: "Chuyến đi rất tốt.", rating: 5 })
    .expect(201);
  assert.equal(await ReviewCareCase.exists({ reviewId: positive.body.data.review.id }), null);
});

test("Chỉ một yêu cầu đồng thời tạo review cho cùng một đơn", async () => {
  const customer = await Customer.create({ email: "verified-race@example.com", fullName: "Khách kiểm tra trùng" });
  const customerCookie = "customer_token=" + require("../helpers/customer-auth.helper").sign(customer);
  const tour = await Tour.findById(tourId);
  assert.ok(tour);
  const order = await Order.create({
    code: "VERIFIED-REVIEW-RACE",
    fullName: customer.fullName,
    phone: "0902222222",
    customerId: customer.id,
    status: "done",
    paymentStatus: "paid",
    items: [{ tourId, locationFrom: cityId, quantityAdult: 1, quantityChildren: 0, quantityBaby: 0 }]
  });
  const send = () => request(app)
    .post(`/api/v1/customer/reviews/${tour.slug}`)
    .set("Cookie", customerCookie)
    .send({ orderId: order.id, content: "Đánh giá gửi cùng lúc.", rating: 5 });
  const responses = await Promise.all([send(), send()]);
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  assert.equal(await Review.countDocuments({ verifiedOrderId: order._id }), 1);
});

test("API không phục vụ trang Pug hoặc đường dẫn không tồn tại", async () => {
  await request(app).get("/").expect(404).expect("Content-Type", /json/);
  await request(app).get("/api/v1/not-found").expect(404).expect("Content-Type", /json/);
});

test("Browser return VNPay không trả JSON cho người dùng", async () => {
  const response = await request(app).get("/api/v1/order/payment-vnpay-result").query({ vnp_SecureHash: "invalid" }).expect(303);
  assert.equal(response.headers.location, "http://localhost:3000/order/payment-error");
});

test("API dùng DTO có danh sách trường cho phép và không trả tên template", async () => {
  const { accountDto, contextDto } = await import("../src/helpers/dto");
  assert.deepEqual(accountDto({ id: "123", fullName: "Quản trị", password: "hash", internalSecret: "private", tokenVersion: 8 }), {
    id: "123", fullName: "Quản trị"
  });
  assert.deepEqual(contextDto({ permissions: ["tour-view"], account: { id: "123", password: "hash" }, privateContext: "hidden", api: true }), {
    permissions: ["tour-view"], account: { id: "123" }
  });
  const response = await request(app).get("/api/v1/").expect(200);
  assert.equal(response.body.page, undefined);
  assert.equal(response.body.data.api, undefined);
  const redirect = await request(app).get("/api/v1/tour/detail/slug-khong-ton-tai").expect(200);
  assert.deepEqual(redirect.body, { code: "success", redirect: "/" });
});

test("Coupon preview trả giá server, kiểm tra tổng chỗ và không giữ chỗ", async () => {
  const base = await Tour.findById(tourId);
  const secondCity = await City.create({ name: "Đà Nẵng" });
  const freshTour = await Tour.create({ name: "Tour coupon", category: base.category, status: "active", locations: [cityId, secondCity.id], departureDate: new Date(Date.now() + 86400000 * 5), priceAdult: 1000000, priceNewAdult: 1000000, stockAdult: 3 });
  await require("../models/coupon.model").create({ code: "API10", percent: 10, minTotal: 0, maxDiscount: 0, expiresAt: new Date(Date.now() + 86400000), status: "active" });
  const item = { tourId: freshTour.id, locationFrom: cityId, quantityAdult: 2, quantityChildren: 0, quantityBaby: 0 };
  const quote = await request(app).post("/api/v1/cart/coupon").send({ couponCode: "API10", items: [item] }).expect(200);
  assert.equal(quote.body.subTotal, 2000000);
  assert.equal(quote.body.discount, 200000);
  assert.equal(quote.body.total, 1800000);
  await request(app).post("/api/v1/cart/coupon").send({ couponCode: "API10", items: [item, { ...item, locationFrom: secondCity.id }] }).expect(400);
  assert.equal((await Tour.findById(freshTour.id)).stockAdult, 3);
});

test("Lọc đơn hàng kết hợp trạng thái, phương thức, đối soát và ngày tạo", async () => {
  const jwt = require("jsonwebtoken");
  const Order = require("../models/order.model");
  const role = await Role.create({ name: "Xem đơn kiểm thử", permissions: ["order-view"] });
  const account = await Account.create({ fullName: "Người xem đơn", email: "orders@example.com", password: "test-hash", status: "active", role: role.id });
  const viewerCookie = `token=${jwt.sign({ id: account.id, email: account.email, purpose: "login", tokenVersion: 0 }, process.env.JWT_SECRET)}`;
  await Order.create([
    { code: "FILTER-REVIEW", fullName: "Khách lọc", phone: "0900000000", paymentMethod: "vnpay", paymentStatus: "paid", status: "cancel", paymentReview: true, createdAt: new Date("2026-01-02T10:00:00Z") },
    { code: "FILTER-LEGACY", fullName: "Khách cũ", phone: "0900000000", paymentMethod: "vnpay", paymentStatus: "paid", status: "cancel", createdAt: new Date("2026-01-02T09:00:00Z") },
    { code: "FILTER-OTHER", fullName: "Khách lọc", phone: "0900000000", paymentMethod: "bank", paymentStatus: "paid", status: "done", createdAt: new Date("2026-01-02T10:00:00Z") }
  ]);
  const response = await request(app).get("/api/v1/admin/order/list").set("Cookie", viewerCookie).query({ status: "cancel", paymentStatus: "paid", paymentMethod: "vnpay", paymentReview: "true", startDate: "2026-01-02", endDate: "2026-01-02" }).expect(200);
  assert.deepEqual(response.body.data.orderList.map((order: { code: string }) => order.code), ["FILTER-REVIEW", "FILTER-LEGACY"]);
  const outside = await request(app).get("/api/v1/admin/order/list").set("Cookie", viewerCookie).query({ keyword: "FILTER-", startDate: "2026-01-03" }).expect(200);
  assert.equal(outside.body.data.orderList.length, 0);
});

test("Quản lý banner kiểm tra quyền, liên kết và trạng thái hiển thị", async () => {
  const role = await Role.create({ name: "Quản lý banner", permissions: ["setting-manage"] });
  const account = await Account.create({
    fullName: "Quản trị banner", email: "banner@example.com",
    password: await bcrypt.hash("Password@123", 10), status: "active", role: role.id
  });
  const login = await request(app).post("/api/v1/admin/account/login")
    .send({ email: account.email, password: "Password@123", rememberPassword: false }).expect(200);
  const bannerCookie = (login.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  const payload = {
    title: "Tour nổi bật", placement: "horizontal", source: "upload",
    image: "https://example.com/banner.jpg", target: "tour", targetId: tourId,
    position: 1, status: "active"
  };
  await request(app).get("/api/v1/admin/banner/list").expect(401);
  await request(app).post("/api/v1/admin/banner/create").set("Cookie", cookie).send(payload).expect(403);
  await request(app).post("/api/v1/admin/banner/create").set("Cookie", bannerCookie)
    .send({ ...payload, target: "promotion", href: "//evil.example" }).expect(400);
  await request(app).post("/api/v1/admin/banner/create").set("Cookie", bannerCookie).send(payload).expect(200);
  const list = await request(app).get("/api/v1/admin/banner/list").set("Cookie", bannerCookie).expect(200);
  const id = list.body.data.bannerList[0].id;
  const home = await request(app).get("/api/v1/").expect(200);
  assert.equal(home.body.data.banners[0].href, `/tour/${home.body.data.tourListSection2[0].slug}`);
  await request(app).patch(`/api/v1/admin/banner/edit/${id}`).set("Cookie", bannerCookie)
    .send({ ...payload, status: "inactive" }).expect(200);
  const hidden = await request(app).get("/api/v1/").expect(200);
  assert.equal(hidden.body.data.banners.length, 0);
  await request(app).patch(`/api/v1/admin/banner/delete/${id}`).set("Cookie", bannerCookie).send({}).expect(200);
});

test("Tin tức chỉ xuất bản bài hoạt động và bảo vệ CRUD", async () => {
  const role = await Role.create({ name: "Quản lý tin", permissions: ["setting-manage"] });
  const account = await Account.create({
    fullName: "Quản trị tin", email: "article@example.com",
    password: await bcrypt.hash("Password@123", 10), status: "active", role: role.id
  });
  const login = await request(app).post("/api/v1/admin/account/login")
    .send({ email: account.email, password: "Password@123", rememberPassword: false }).expect(200);
  const articleCookie = (login.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  const payload = {
    title: "Khám phá Đà Lạt", summary: "Gợi ý lịch trình cuối tuần",
    image: "/assets/images/blog-1.jpg", content: "<p>Nội dung</p><script>alert(1)</script>", status: "inactive"
  };
  await request(app).post("/api/v1/admin/blog/create").send(payload).expect(401);
  await request(app).post("/api/v1/admin/blog/create").set("Cookie", cookie).send(payload).expect(403);
  await request(app).post("/api/v1/admin/blog/create").set("Cookie", articleCookie).send(payload).expect(200);
  const list = await request(app).get("/api/v1/admin/blog/list").set("Cookie", articleCookie).expect(200);
  const article = list.body.data.articles[0];
  await request(app).get(`/api/v1/blog/${article.slug}`).expect(404);
  await request(app).patch(`/api/v1/admin/blog/edit/${article.id}`).set("Cookie", articleCookie)
    .send({ ...payload, status: "active" }).expect(200);
  const detail = await request(app).get(`/api/v1/blog/${article.slug}`).expect(200);
  assert.equal(detail.body.data.article.content, "<p>Nội dung</p>");
  const home = await request(app).get("/api/v1/").expect(200);
  assert.equal(home.body.data.articleList[0].slug, article.slug);
  await request(app).patch(`/api/v1/admin/blog/delete/${article.id}`).set("Cookie", articleCookie).send({}).expect(200);
  await request(app).get(`/api/v1/blog/${article.slug}`).expect(404);
});

test("Logo trang chủ lưu ảnh tải lên và trả về cho storefront", async () => {
  const role = await Role.create({ name: "Quản lý logo", permissions: ["setting-manage"] });
  const account = await Account.create({
    fullName: "Quản trị logo", email: "logo@example.com",
    password: await bcrypt.hash("Password@123", 10), status: "active", role: role.id
  });
  const login = await request(app).post("/api/v1/admin/account/login")
    .send({ email: account.email, password: "Password@123", rememberPassword: false }).expect(200);
  const logoCookie = (login.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
  await request(app).patch("/api/v1/admin/setting/branding").set("Cookie", logoCookie)
    .attach("logo", png, { filename: "logo.png", contentType: "image/png" }).expect(200);
  const site = await request(app).get("/api/v1/site").expect(200);
  const logo = site.body.data.settingWebsiteInfo.logo;
  assert.match(logo, /^\/api\/v1\/branding\/logo\/[a-f0-9]{24}$/);
  const image = await request(app).get(logo).expect(200).expect("Content-Type", /image\/png/);
  assert.deepEqual(image.body, png);
  const branding = await request(app).get("/api/v1/admin/setting/branding").set("Cookie", logoCookie).expect(200);
  assert.equal(branding.body.data.record.logo, logo);
  await request(app).patch("/api/v1/admin/setting/branding").set("Cookie", logoCookie)
    .attach("logo", Buffer.from("not an image"), { filename: "logo.png", contentType: "image/png" }).expect(400);
  await request(app).patch("/api/v1/admin/setting/branding").set("Cookie", logoCookie)
    .field("clearLogo", "true").expect(200);
  const cleared = await request(app).get("/api/v1/site").expect(200);
  assert.equal(cleared.body.data.settingWebsiteInfo.logo, "");
});

test("Đổi trạng thái mã giảm giá không báo thành công khi mã không tồn tại", async () => {
  const role = await Role.create({ name: "Quản lý mã kiểm thử", permissions: ["coupon-manage"] });
  const account = await Account.create({
    fullName: "Quản trị mã", email: "coupon-status@example.com",
    password: await bcrypt.hash("Password@123", 10), status: "active", role: role.id
  });
  const login = await request(app).post("/api/v1/admin/account/login")
    .send({ email: account.email, password: "Password@123", rememberPassword: false }).expect(200);
  const token = (login.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  const missingId = new mongoose.Types.ObjectId().toString();
  const missing = await request(app).patch(`/api/v1/admin/coupon/${missingId}`).set("Cookie", token)
    .send({ status: "inactive" });
  const invalid = await request(app).patch("/api/v1/admin/coupon/invalid").set("Cookie", token)
    .send({ status: "inactive" });
  assert.deepEqual([missing.status, invalid.status], [404, 400]);
});

test("API ảnh logo từ chối mã ảnh sai và ảnh không tồn tại", async () => {
  await request(app).get("/api/v1/branding/logo/invalid").expect(404);
  await request(app).get(`/api/v1/branding/logo/${new mongoose.Types.ObjectId()}`).expect(404);
});

test("Thao tác hàng loạt không báo thành công cho ID không tồn tại", async () => {
  const role = await Role.create({
    name: "Quản lý hàng loạt",
    permissions: ["tour-edit", "category-edit"]
  });
  const account = await Account.create({
    fullName: "Quản trị hàng loạt", email: "bulk-audit@example.com",
    password: await bcrypt.hash("Password@123", 10), status: "active", role: role.id
  });
  const login = await request(app).post("/api/v1/admin/account/login")
    .send({ email: account.email, password: "Password@123", rememberPassword: false }).expect(200);
  const token = (login.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  const id = new mongoose.Types.ObjectId().toString();
  const statuses = [];
  for (const resource of ["tour", "category"]) {
    const response = await request(app).patch(`/api/v1/admin/${resource}/change-multi`)
      .set("Cookie", token).send({ value: "active", ids: [id] });
    statuses.push(response.status);
  }
  assert.deepEqual(statuses, [404, 404]);
  const category = await Category.create({ name: "Danh mục hàng loạt", status: "active" });
  const tour = await Tour.create({ name: "Tour hàng loạt", category: category.id, status: "active" });
  for (const [resource, record] of [["tour", tour], ["category", category]] as const) {
    const endpoint = `/api/v1/admin/${resource}/change-multi`;
    const result = await request(app).patch(endpoint).set("Cookie", token)
      .send({ value: "inactive", ids: [record.id] }).expect(200);
    assert.equal(result.body.count, 1);
    await request(app).patch(endpoint).set("Cookie", token)
      .send({ value: "inactive", ids: ["invalid"] }).expect(400);
    await request(app).patch(endpoint).set("Cookie", token)
      .send({ value: "unknown", ids: [record.id] }).expect(400);
  }
  assert.equal((await Tour.findById(tour.id)).status, "inactive");
  assert.equal((await Category.findById(category.id)).status, "inactive");
});

test("Khách đánh giá tour, bình luận tin tức và chỉ sửa được phản hồi của trình duyệt mình", async () => {
  const Article = require("../models/article.model");
  const category = await Category.create({ name: "Danh mục đánh giá", status: "active", parent: "" });
  const tour = await Tour.create({ name: "Tour đánh giá", category: category.id, status: "active" });
  const article = await Article.create({
    title: "Bài viết bình luận", slug: "bai-viet-binh-luan",
    summary: "Tóm tắt", image: "/assets/images/blog-1.jpg", content: "<p>Nội dung</p>", status: "active"
  });
  const tourPath = `/api/v1/reviews/tour/${tour.slug}`;
  const articlePath = `/api/v1/reviews/article/${article.slug}`;
  const payload = { authorName: "Khách thử", content: "Hành trình rất tốt", rating: 4 };
  await request(app).post(tourPath).send({ ...payload, rating: 6 }).expect(400);
  await request(app).post(tourPath).send({ ...payload, ownerHash: "forged" }).expect(400);
  await request(app).post("/api/v1/reviews/tour/khong-ton-tai").send(payload).expect(404);
  const created = await request(app).post(tourPath).send(payload).expect(201);
  const owner = (created.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  const id = created.body.data.review.id;
  assert.equal(created.body.data.review.canEdit, true);
  assert.equal(created.body.data.review.ownerHash, undefined);
  const publicList = await request(app).get(tourPath).expect(200);
  assert.equal(publicList.body.data.average, 4);
  assert.equal(publicList.body.data.reviews[0].canEdit, false);
  assert.equal(publicList.body.data.reviews[0].verifiedPurchase, false);
  assert.equal(publicList.body.data.reviews[0].ownerHash, undefined);
  const ownList = await request(app).get(tourPath).set("Cookie", owner).expect(200);
  assert.equal(ownList.body.data.reviews[0].canEdit, true);
  await request(app).patch(`/api/v1/reviews/item/${id}`).send(payload).expect(403);
  await request(app).delete(`/api/v1/reviews/item/${id}`).expect(403);
  await request(app).patch(`/api/v1/reviews/item/${id}`).set("Cookie", owner)
    .send({ ...payload, rating: 5 }).expect(200);
  assert.equal((await request(app).get(tourPath)).body.data.average, 5);
  await request(app).post(articlePath).set("Cookie", owner)
    .send({ authorName: "Khách thử", content: "Bài viết hữu ích", rating: null }).expect(201);
  const comments = await request(app).get(articlePath).expect(200);
  assert.equal(comments.body.data.total, 1);
  assert.equal(comments.body.data.rated, 0);
  await request(app).delete(`/api/v1/reviews/item/${id}`).set("Cookie", owner).expect(200);
  assert.equal((await request(app).get(tourPath)).body.data.total, 0);
  await Article.updateOne({ _id: article.id }, { status: "inactive" });
  await request(app).get(articlePath).expect(404);
  await request(app).post(articlePath).send(payload).expect(404);
});

test("Quản trị chỉ đọc đánh giá và lọc theo danh mục, tour, bài viết", async () => {
  const role = await Role.create({ name: "Xem đánh giá", permissions: ["setting-manage"] });
  const account = await Account.create({
    fullName: "Quản trị đánh giá", email: "review-admin@example.com",
    password: await bcrypt.hash("Password@123", 10), status: "active", role: role.id
  });
  const login = await request(app).post("/api/v1/admin/account/login")
    .send({ email: account.email, password: "Password@123", rememberPassword: false }).expect(200);
  const token = (login.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  await request(app).get("/api/v1/admin/review/list").expect(401);
  const list = await request(app).get("/api/v1/admin/review/list?type=tour").set("Cookie", token).expect(200);
  assert.ok(list.body.data.categories.length);
  assert.ok(list.body.data.tours.length);
  assert.ok(list.body.data.reviews.every(item => item.targetType === "tour" && !item.ownerHash));
  const verified = await request(app).get("/api/v1/admin/review/list?verification=verified").set("Cookie", token).expect(200);
  assert.ok(verified.body.data.reviews.length > 0);
  assert.ok(verified.body.data.reviews.every(item => item.verifiedPurchase));
  assert.ok(verified.body.data.reviews.every(item => !("verifiedOrderId" in item) && !("verifiedCustomerId" in item)));
  const community = await request(app).get("/api/v1/admin/review/list?verification=community").set("Cookie", token).expect(200);
  assert.ok(community.body.data.reviews.every(item => !item.verifiedPurchase));
  await request(app).get("/api/v1/admin/review/list?type=article&verification=verified").set("Cookie", token).expect(400);
  await request(app).get("/api/v1/admin/review/list?type=article&categoryId=invalid").set("Cookie", token).expect(400);
  const mutation = await request(app).patch("/api/v1/admin/review/list").set("Cookie", token).send({});
  assert.ok([404, 405].includes(mutation.status));
});

test("Báo cáo thư mời tính theo ngày Việt Nam và chỉ ghép review sau lúc gửi", async t => {
  const reportRole = await Role.create({
    name: "Xem báo cáo thư mời",
    permissions: ["setting-manage"]
  });
  const reportAdmin = await Account.create({
    fullName: "Quản trị báo cáo thư mời",
    email: "review-report-admin@example.com",
    password: await bcrypt.hash("Password@123", 10),
    status: "active",
    role: reportRole.id
  });
  const login = await request(app).post("/api/v1/admin/account/login")
    .send({ email: reportAdmin.email, password: "Password@123", rememberPassword: false })
    .expect(200);
  const reportCookie = (login.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  const endpoint = "/api/v1/admin/review/invitations/report";

  await request(app).get(endpoint).expect(401);
  await request(app).get(endpoint).set("Cookie", cookie).expect(403);

  const firstOrderId = new mongoose.Types.ObjectId();
  const secondOrderId = new mongoose.Types.ObjectId();
  const pendingOrderId = new mongoose.Types.ObjectId();
  const sendingOrderId = new mongoose.Types.ObjectId();
  const failedOrderId = new mongoose.Types.ObjectId();
  const otherTourOrderId = new mongoose.Types.ObjectId();
  const originalTour = await Tour.findById(tourId);
  assert.ok(originalTour);
  const otherTour = await Tour.create({
    name: "Tour báo cáo khác",
    category: originalTour.category,
    status: "active",
    locations: [cityId],
    departureDate: new Date("2020-02-10T00:00:00.000Z"),
    priceAdult: 1000000,
    priceNewAdult: 900000,
    stockAdult: 2
  });
  t.after(async () => {
    await Mail.deleteMany({
      key: {
        $in: [
          ...[firstOrderId, secondOrderId, pendingOrderId, sendingOrderId, failedOrderId]
            .map(orderId => `review-followup:${orderId}:${tourId}`),
          `review-followup:${otherTourOrderId}:${otherTour.id}`
        ]
      }
    });
    await Review.deleteMany({ verifiedOrderId: { $in: [firstOrderId, secondOrderId] } });
    await Tour.deleteOne({ _id: otherTour.id });
  });
  await Review.create({
    targetType: "tour",
    targetId: tourId,
    targetTitle: "Tour kiểm thử API",
    authorName: "Khách đánh giá sau thư",
    content: "Review tạo sau thời điểm gửi thư.",
    rating: 5,
    verifiedOrderId: firstOrderId,
    createdAt: new Date("2020-01-02T00:00:00.000Z"),
    updatedAt: new Date("2020-01-02T00:00:00.000Z")
  });
  await Review.create({
    targetType: "tour",
    targetId: tourId,
    targetTitle: "Tour kiểm thử API",
    authorName: "Khách đánh giá trước thư",
    content: "Review tạo trước thời điểm gửi thư.",
    rating: 4,
    verifiedOrderId: secondOrderId,
    createdAt: new Date("2020-01-31T10:00:00.000Z"),
    updatedAt: new Date("2020-01-31T10:00:00.000Z")
  });
  await Mail.create([
    {
      key: `review-followup:${firstOrderId}:${tourId}`,
      email: "report-first@example.com",
      subject: "Thư đã gửi đầu kỳ",
      content: "Nội dung",
      status: "sent",
      sentAt: new Date("2019-12-31T17:00:00.000Z"),
      createdAt: new Date("2019-12-31T17:00:00.000Z"),
      updatedAt: new Date("2019-12-31T17:00:00.000Z")
    },
    {
      key: `review-followup:${secondOrderId}:${tourId}`,
      email: "report-second@example.com",
      subject: "Thư đã gửi cuối kỳ",
      content: "Nội dung",
      status: "sent",
      sentAt: new Date("2020-01-31T16:59:59.999Z"),
      createdAt: new Date("2020-01-31T16:59:59.999Z"),
      updatedAt: new Date("2020-01-31T16:59:59.999Z")
    },
    {
      key: `review-followup:${pendingOrderId}:${tourId}`,
      email: "report-pending@example.com",
      subject: "Thư đang chờ",
      content: "Nội dung",
      status: "pending",
      createdAt: new Date("2020-01-15T00:00:00.000Z"),
      updatedAt: new Date("2020-01-15T00:00:00.000Z")
    },
    {
      key: `review-followup:${sendingOrderId}:${tourId}`,
      email: "report-sending@example.com",
      subject: "Thư đang gửi",
      content: "Nội dung",
      status: "sending",
      createdAt: new Date("2020-01-16T00:00:00.000Z"),
      updatedAt: new Date("2020-01-16T00:00:00.000Z")
    },
    {
      key: `review-followup:${failedOrderId}:${tourId}`,
      email: "report-failed@example.com",
      subject: "Thư thất bại",
      content: "Nội dung",
      status: "failed",
      createdAt: new Date("2020-01-17T00:00:00.000Z"),
      updatedAt: new Date("2020-01-17T00:00:00.000Z")
    },
    {
      key: `review-followup:${otherTourOrderId}:${otherTour.id}`,
      email: "report-other-tour@example.com",
      subject: "Thư của tour khác",
      content: "Nội dung",
      status: "sent",
      sentAt: new Date("2020-01-20T00:00:00.000Z"),
      createdAt: new Date("2020-01-20T00:00:00.000Z"),
      updatedAt: new Date("2020-01-20T00:00:00.000Z")
    }
  ]);

  const reportResponse = await request(app)
    .get(endpoint)
    .query({ startDate: "2020-01-01", endDate: "2020-01-31", tourId })
    .set("Cookie", reportCookie)
    .expect(200);
  const report = reportResponse.body.data;
  assert.equal(report.period.timeZone, "Asia/Ho_Chi_Minh");
  assert.deepEqual(report.summary, {
    pending: 1,
    sending: 1,
    sent: 2,
    failed: 1,
    reviews: 1,
    conversionRate: 50
  });
  assert.equal(report.byTour.length, 1);
  assert.equal(report.byTour[0].tourId, tourId);
  assert.equal(report.byTour[0].reviews, 1);
  assert.ok(report.tours.some((tour: { id: string }) => tour.id === tourId));
  const uppercaseTourReport = await request(app).get(endpoint)
    .query({ startDate: "2020-01-01", endDate: "2020-01-31", tourId: tourId.toUpperCase() })
    .set("Cookie", reportCookie)
    .expect(200);
  assert.equal(uppercaseTourReport.body.data.summary.sent, 2);

  const allToursReport = await request(app).get(endpoint)
    .query({ startDate: "2020-01-01", endDate: "2020-01-31" })
    .set("Cookie", reportCookie)
    .expect(200);
  assert.equal(allToursReport.body.data.summary.sent, 3);
  assert.equal(allToursReport.body.data.byTour.length, 2);
  const otherTourReport = await request(app).get(endpoint)
    .query({ startDate: "2020-01-01", endDate: "2020-01-31", tourId: otherTour.id })
    .set("Cookie", reportCookie)
    .expect(200);
  assert.equal(otherTourReport.body.data.summary.sent, 1);
  assert.equal(otherTourReport.body.data.summary.reviews, 0);
  assert.equal(otherTourReport.body.data.byTour[0].tourId, otherTour.id);

  await request(app).get(endpoint)
    .query({ startDate: "2020-02-01", endDate: "2020-01-31" })
    .set("Cookie", reportCookie)
    .expect(400);
  await request(app).get(endpoint)
    .query({ startDate: "2020-01-01", endDate: "2021-01-02" })
    .set("Cookie", reportCookie)
    .expect(400);
  await request(app).get(endpoint)
    .query({ startDate: "2020-01-01", endDate: "2020-01-31", tourId: "invalid" })
    .set("Cookie", reportCookie)
    .expect(400);

  const emptyReport = await request(app).get(endpoint)
    .query({ startDate: "2021-01-01", endDate: "2021-01-31", tourId })
    .set("Cookie", reportCookie)
    .expect(200);
  assert.equal(emptyReport.body.data.summary.sent, 0);
  assert.equal(emptyReport.body.data.summary.conversionRate, 0);
  assert.equal(emptyReport.body.data.byTour[0].conversionRate, 0);

});

test("Quản trị theo dõi và chỉ xếp lại thư mời đánh giá còn đủ điều kiện", async () => {
  const eligibleCustomer = await Customer.create({
    email: "invite-eligible@example.com",
    fullName: "Khách đủ điều kiện",
    reviewOptIn: true
  });
  const eligibleOrder = await Order.create({
    code: "INVITE-ADMIN-1",
    fullName: "Khách <script>alert(1)</script>",
    phone: "0902222222",
    email: "old-address@example.com",
    customerId: eligibleCustomer.id,
    status: "done",
    paymentStatus: "paid",
    items: [{
      tourId,
      locationFrom: cityId,
      quantityAdult: 1,
      quantityChildren: 0,
      quantityBaby: 0
    }]
  });
  const retryable = await Mail.create({
    key: `review-followup:${eligibleOrder.id}:${tourId}`,
    email: "old-address@example.com",
    subject: "Mời đánh giá Tour kiểm thử API · INVITE-ADMIN-1",
    content: "Nội dung cũ",
    status: "failed",
    attempts: 5
  });

  const reviewedCustomer = await Customer.create({
    email: "invite-reviewed@example.com",
    fullName: "Khách đã đánh giá",
    reviewOptIn: true
  });
  const reviewedOrder = await Order.create({
    code: "INVITE-ADMIN-2",
    fullName: "Khách đã đánh giá",
    phone: "0903333333",
    customerId: reviewedCustomer.id,
    status: "done",
    paymentStatus: "paid",
    items: [{
      tourId,
      locationFrom: cityId,
      quantityAdult: 1,
      quantityChildren: 0,
      quantityBaby: 0
    }]
  });
  await Review.create({
    targetType: "tour",
    targetId: tourId,
    targetTitle: "Tour kiểm thử API",
    authorName: "Khách đã đánh giá",
    content: "Chuyến đi tốt",
    rating: 5,
    verifiedOrderId: reviewedOrder.id,
    verifiedCustomerId: reviewedCustomer.id
  });
  const reviewedJob = await Mail.create({
    key: `review-followup:${reviewedOrder.id}:${tourId}`,
    email: reviewedCustomer.email,
    subject: "Mời đánh giá Tour kiểm thử API · INVITE-ADMIN-2",
    content: "Nội dung cũ",
    status: "failed",
    attempts: 5
  });
  const legacyJob = await Mail.create({
    key: `review-followup:${eligibleOrder.id}`,
    email: eligibleCustomer.email,
    subject: "Thư mời cũ cấp đơn",
    content: "Nội dung cũ",
    status: "failed"
  });
  const unrelatedJob = await Mail.create({
    key: "customer-notice-unrelated",
    email: eligibleCustomer.email,
    subject: "Thông báo đơn hàng",
    content: "Nội dung khác",
    status: "failed"
  });

  const optedOutCustomer = await Customer.create({
    email: "invite-opted-out@example.com",
    fullName: "Khách đã tắt thư",
    reviewOptIn: false
  });
  const optedOutOrder = await Order.create({
    code: "INVITE-ADMIN-3",
    fullName: "Khách đã tắt thư",
    phone: "0904444444",
    customerId: optedOutCustomer.id,
    status: "done",
    paymentStatus: "paid",
    items: [{
      tourId,
      locationFrom: cityId,
      quantityAdult: 1,
      quantityChildren: 0,
      quantityBaby: 0
    }]
  });
  const optedOutJob = await Mail.create({
    key: `review-followup:${optedOutOrder.id}:${tourId}`,
    email: optedOutCustomer.email,
    subject: "Mời đánh giá Tour kiểm thử API · INVITE-ADMIN-3",
    content: "Nội dung cũ",
    status: "failed",
    attempts: 5
  });

  const hiddenCustomer = await Customer.create({
    email: "invite-hidden@example.com",
    fullName: "Khách có tour ẩn",
    reviewOptIn: true
  });
  const hiddenOrder = await Order.create({
    code: "INVITE-ADMIN-4",
    fullName: "Khách có tour ẩn",
    phone: "0905555555",
    customerId: hiddenCustomer.id,
    status: "done",
    paymentStatus: "paid",
    items: [{
      tourId,
      locationFrom: cityId,
      quantityAdult: 1,
      quantityChildren: 0,
      quantityBaby: 0
    }]
  });
  const hiddenJob = await Mail.create({
    key: `review-followup:${hiddenOrder.id}:${tourId}`,
    email: hiddenCustomer.email,
    subject: "Mời đánh giá Tour kiểm thử API · INVITE-ADMIN-4",
    content: "Nội dung cũ",
    status: "failed",
    attempts: 5
  });
  const unfinishedCustomer = await Customer.create({
    email: "invite-unfinished@example.com",
    fullName: "Khách chưa đi tour",
    reviewOptIn: true
  });
  const unfinishedOrder = await Order.create({
    code: "INVITE-ADMIN-5",
    fullName: "Khách chưa đi tour",
    phone: "0906666666",
    customerId: unfinishedCustomer.id,
    status: "initial",
    paymentStatus: "paid",
    items: [{
      tourId,
      locationFrom: cityId,
      quantityAdult: 1,
      quantityChildren: 0,
      quantityBaby: 0
    }]
  });
  const unfinishedJob = await Mail.create({
    key: `review-followup:${unfinishedOrder.id}:${tourId}`,
    email: unfinishedCustomer.email,
    subject: "Mời đánh giá Tour kiểm thử API · INVITE-ADMIN-5",
    content: "Nội dung cũ",
    status: "failed",
    attempts: 5
  });

  const role = await Role.create({
    name: "Theo dõi thư mời",
    permissions: ["setting-manage"]
  });
  const admin = await Account.create({
    fullName: "Quản trị thư mời",
    email: "review-invitation-admin@example.com",
    password: await bcrypt.hash("Password@123", 10),
    status: "active",
    role: role.id
  });
  const login = await request(app).post("/api/v1/admin/account/login")
    .send({ email: admin.email, password: "Password@123", rememberPassword: false })
    .expect(200);
  const adminCookie = (login.headers["set-cookie"] as unknown as string[])[0].split(";")[0];

  await request(app).get("/api/v1/admin/review/invitations").expect(401);
  const list = await request(app)
    .get("/api/v1/admin/review/invitations?status=failed&keyword=INVITE-ADMIN-1")
    .set("Cookie", adminCookie)
    .expect(200);
  assert.equal(list.body.data.total, 1);
  assert.equal(list.body.data.invitations[0].orderCode, "INVITE-ADMIN-1");
  assert.equal(list.body.data.invitations[0].canRetry, true);
  assert.equal(list.body.data.counts.failed, 1);
  assert.equal(list.body.data.invitations.some(item => item.id === reviewedJob.id), false);
  await request(app)
    .get("/api/v1/admin/review/invitations?status=invalid")
    .set("Cookie", adminCookie)
    .expect(400);
  const allInvitations = await request(app)
    .get("/api/v1/admin/review/invitations")
    .set("Cookie", adminCookie)
    .expect(200);
  assert.equal(allInvitations.body.data.total, 5);
  assert.equal(allInvitations.body.data.invitations.some(item => item.id === legacyJob.id), false);
  assert.equal(allInvitations.body.data.invitations.some(item => item.id === unrelatedJob.id), false);

  const retryResults = await Promise.all([
    request(app).post(`/api/v1/admin/review/invitations/${retryable.id}/retry`).set("Cookie", adminCookie).send({}),
    request(app).post(`/api/v1/admin/review/invitations/${retryable.id}/retry`).set("Cookie", adminCookie).send({})
  ]);
  assert.deepEqual(retryResults.map(result => result.status).sort(), [200, 409]);
  const retriedJob = await Mail.findById(retryable.id);
  assert.equal(retriedJob.status, "pending");
  assert.equal(retriedJob.attempts, 0);
  assert.equal(retriedJob.manualRetries, 1);
  assert.equal(retriedJob.email, eligibleCustomer.email);
  assert.match(retriedJob.content, /verified-reviews-title/);
  assert.match(retriedJob.content, /&lt;script&gt;/);
  assert.doesNotMatch(retriedJob.content, /<script>/);

  const reviewedList = await request(app)
    .get("/api/v1/admin/review/invitations?keyword=INVITE-ADMIN-2")
    .set("Cookie", adminCookie)
    .expect(200);
  assert.equal(reviewedList.body.data.invitations[0].canRetry, false);
  assert.match(reviewedList.body.data.invitations[0].retryBlockReason, /đã gửi đánh giá/);
  await request(app)
    .post(`/api/v1/admin/review/invitations/${reviewedJob.id}/retry`)
    .set("Cookie", adminCookie)
    .send({})
    .expect(409);
  assert.equal((await Mail.findById(reviewedJob.id)).status, "failed");
  await request(app)
    .post(`/api/v1/admin/review/invitations/${optedOutJob.id}/retry`)
    .set("Cookie", adminCookie)
    .send({})
    .expect(409);
  assert.equal((await Mail.findById(optedOutJob.id)).status, "failed");
  await request(app)
    .post(`/api/v1/admin/review/invitations/${unfinishedJob.id}/retry`)
    .set("Cookie", adminCookie)
    .send({})
    .expect(409);
  assert.equal((await Mail.findById(unfinishedJob.id)).status, "failed");

  const tourBeforeHide = await Tour.findById(tourId).select("status");
  await Tour.updateOne({ _id: tourId }, { status: "inactive" });
  try {
    const hiddenRetry = await request(app)
      .post(`/api/v1/admin/review/invitations/${hiddenJob.id}/retry`)
      .set("Cookie", adminCookie)
      .send({})
      .expect(409);
    assert.match(hiddenRetry.body.message, /Tour không còn hiển thị/);
    assert.equal((await Mail.findById(hiddenJob.id)).status, "failed");
  } finally {
    await Tour.updateOne({ _id: tourId }, { status: tourBeforeHide?.status || "active" });
  }

  const deniedRole = await Role.create({ name: "Không có quyền thư mời", permissions: ["tour-view"] });
  const deniedAccount = await Account.create({
    fullName: "Không có quyền",
    email: "review-invitation-denied@example.com",
    password: await bcrypt.hash("Password@123", 10),
    status: "active",
    role: deniedRole.id
  });
  const deniedLogin = await request(app).post("/api/v1/admin/account/login")
    .send({ email: deniedAccount.email, password: "Password@123", rememberPassword: false })
    .expect(200);
  const deniedCookie = (deniedLogin.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  await request(app)
    .get("/api/v1/admin/review/invitations")
    .set("Cookie", deniedCookie)
    .expect(403);
});

test("Banner trang tin có hai vị trí riêng, liên kết bài viết và không lẫn trang chủ", async () => {
  const Article = require("../models/article.model");
  const article = await Article.create({
    title: "Tin cho banner", slug: "tin-cho-banner", summary: "Tóm tắt",
    image: "/assets/images/blog-1.jpg", content: "<p>Nội dung</p>", status: "active"
  });
  const role = await Role.create({ name: "Quản lý quảng cáo tin", permissions: ["setting-manage"] });
  const account = await Account.create({
    fullName: "Quản trị quảng cáo", email: "news-banner@example.com",
    password: await bcrypt.hash("Password@123", 10), status: "active", role: role.id
  });
  const login = await request(app).post("/api/v1/admin/account/login")
    .send({ email: account.email, password: "Password@123", rememberPassword: false }).expect(200);
  const token = (login.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
  const payload = {
    title: "Banner tin trái", placement: "news-left", source: "upload",
    image: "/assets/images/blog-1.jpg", target: "article", targetId: article.id,
    position: 0, status: "active"
  };
  await request(app).post("/api/v1/admin/banner/create").set("Cookie", token)
    .send({ ...payload, source: "article", sourceId: article.id, image: "" }).expect(200);
  await request(app).post("/api/v1/admin/banner/create").set("Cookie", token)
    .send({ ...payload, title: "Banner tin phải", placement: "news-right" }).expect(200);
  const news = await request(app).get("/api/v1/news-banners").expect(200);
  assert.ok(news.body.data.banners.some(item => item.placement === "news-left" && item.href === `/blog/${article.slug}`));
  assert.equal(news.body.data.banners.find(item => item.placement === "news-left" && item.href === `/blog/${article.slug}`).image, article.image);
  assert.ok(news.body.data.banners.some(item => item.placement === "news-right" && item.href === `/blog/${article.slug}`));
  const home = await request(app).get("/api/v1/").expect(200);
  assert.ok(home.body.data.banners.every(item => ["horizontal", "vertical"].includes(item.placement)));
  await Article.updateOne({ _id: article.id }, { status: "inactive" });
  const hidden = await request(app).get("/api/v1/news-banners").expect(200);
  assert.ok(hidden.body.data.banners.every(item => item.href !== `/blog/${article.slug}`));
});

test("Đặt hộ tổng đài dùng chung giữ chỗ, phân quyền và thanh toán", async () => {
  const Order = require("../models/order.model");
  const jwt = require("jsonwebtoken");
  const role = await Role.create({ name: "Tổng đài", permissions: ["phone-order-manage"] });
  const agent = await Account.create({
    fullName: "Nhân viên tổng đài", email: "phone@example.com", password: "hash", status: "active", role: role.id
  });
  const agentCookie = "token=" + jwt.sign({
    id: agent.id, email: agent.email, purpose: "login", tokenVersion: agent.tokenVersion || 0
  }, process.env.JWT_SECRET);
  const category = await Category.findOne({ name: "Trong nước" });
  const phoneTour = await Tour.create({
    name: "Tour dành cho tổng đài", category: category.id, status: "active", locations: [cityId],
    departureDate: new Date(Date.now() + 86400000 * 10),
    priceNewAdult: 1000000, priceNewChildren: 500000, priceNewBaby: 0,
    stockAdult: 3, stockChildren: 2, stockBaby: 2
  });
  await request(app).get("/api/v1/admin/phone-order/list").expect(401);
  await request(app).get("/api/v1/admin/phone-order/list").set("Cookie", cookie).expect(403);
  const options = await request(app).get("/api/v1/admin/phone-order/options?keyword=cho%20t%E1%BB%95ng%20%C4%91%C3%A0i")
    .set("Cookie", agentCookie).expect(200);
  assert.ok(options.body.data.tours.some(item => item.id === phoneTour.id));
  const body = {
    requestId: "1234567890abcdef1234567890abcdef", fullName: "Khách gọi điện", phone: "0901234567",
    note: "Gọi xác nhận", paymentMethod: "vnpay",
    items: [{ tourId: phoneTour.id, locationFrom: cityId, quantityAdult: 1, quantityChildren: 1, quantityBaby: 0 }]
  };
  const created = await request(app).post("/api/v1/admin/phone-order/create").set("Cookie", agentCookie).send(body).expect(200);
  const repeated = await request(app).post("/api/v1/admin/phone-order/create").set("Cookie", agentCookie).send(body).expect(200);
  assert.equal(created.body.orderCode, repeated.body.orderCode);
  const order = await Order.findById(created.body.data.id);
  assert.equal(order.source, "phone");
  assert.equal(order.createdBy, agent.id);
  assert.equal(order.total, 1500000);
  assert.equal(order.paymentStatus, "unpaid");
  assert.equal((await Tour.findById(phoneTour.id)).stockAdult, 2);
  const list = await request(app).get("/api/v1/admin/phone-order/list").set("Cookie", agentCookie).expect(200);
  assert.ok(list.body.data.orderList.every(item => item.source === "phone"));
  await request(app).get("/api/v1/admin/phone-order/edit/" + tourId).set("Cookie", agentCookie).expect(404);
  await request(app).get("/api/v1/admin/phone-order/edit/" + order.id).set("Cookie", agentCookie).expect(200);
  const oldConfig = { VNPAY_SECRET: process.env.VNPAY_SECRET, VNPAY_TMNCODE: process.env.VNPAY_TMNCODE,
    VNPAY_URL: process.env.VNPAY_URL, BACKEND_URL: process.env.BACKEND_URL, WEBSITE_DOMAIN: process.env.WEBSITE_DOMAIN };
  Object.assign(process.env, { VNPAY_SECRET: "test-secret", VNPAY_TMNCODE: "TEST",
    VNPAY_URL: "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html", BACKEND_URL: "http://localhost:5000", WEBSITE_DOMAIN: "http://localhost:3000" });
  try {
    const payment = await request(app).get("/api/v1/order/payment-vnpay")
      .query({ orderCode: order.code, phone: order.phone }).expect(200);
    assert.match(payment.body.redirect, /^https:\/\/sandbox\.vnpayment\.vn\//);
  } finally {
    for(const [key, value] of Object.entries(oldConfig)) {
      if(value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
  await request(app).patch("/api/v1/admin/phone-order/edit/" + order.id).set("Cookie", agentCookie)
    .send({ fullName: order.fullName, phone: order.phone, note: order.note,
      paymentMethod: "vnpay", paymentStatus: "unpaid", status: "cancel" }).expect(200);
  assert.equal((await Tour.findById(phoneTour.id)).stockAdult, 3);
});
