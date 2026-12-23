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



const Setting = require("../models/setting-website-info.model");
const endpoint = "/api/v1/admin/setting/contact-links";
const links = {
  facebookUrl: "https://m.me/travel",
  zaloUrl: "https://zalo.me/0901234567",
  supportPhone: "0901234567"
};

test("Quản trị lưu liên kết và website nhận cấu hình mới", async () => {
  await request(app).get(endpoint).set("Cookie", cookie).expect(200);
  await request(app).patch(endpoint).set("Cookie", cookie).send(links).expect(200);
  const settings = await request(app).get(endpoint).set("Cookie", cookie).expect(200);
  assert.deepEqual(settings.body.data.contactLinks, links);
  const site = await request(app).get("/api/v1/site").expect(200);
  assert.equal(site.body.data.settingWebsiteInfo.facebookUrl, links.facebookUrl);
  assert.equal(site.body.data.settingWebsiteInfo.zaloUrl, links.zaloUrl);
  assert.equal(site.body.data.settingWebsiteInfo.supportPhone, links.supportPhone);
  await request(app).patch(endpoint).set("Cookie", cookie)
    .send({ facebookUrl: "", zaloUrl: "", supportPhone: "" }).expect(200);
  assert.equal((await Setting.findOne({})).supportPhone, "");
});

test("Chặn liên kết không an toàn và yêu cầu thiếu quyền", async () => {
  await request(app).patch(endpoint).send(links).expect(401);
  await request(app).patch(endpoint).set("Cookie", cookie)
    .send({ ...links, facebookUrl: "javascript:alert(1)" }).expect(400);
  await request(app).patch(endpoint).set("Cookie", cookie)
    .send({ ...links, zaloUrl: "https://user:pass@example.com" }).expect(400);
  await request(app).patch(endpoint).set("Cookie", cookie)
    .send({ ...links, supportPhone: "abc" }).expect(400);
  const role = await Role.create({ name: "Chỉ xem", permissions: ["tour-view"] });
  const viewer = await Account.create({
    fullName: "Người xem", email: "viewer@example.com",
    password: await bcrypt.hash("Password123!", 4), status: "active", role: role.id
  });
  await request(app).patch(endpoint).set("Cookie", token(viewer)).send(links).expect(403);
});
