const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const request = require("supertest");
const { io } = require("socket.io-client");
const jwt = require("jsonwebtoken");
const { createApp } = require("../src/app");
const { attachChat } = require("../src/chat-socket");
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");

process.env.JWT_SECRET = "chat-test-secret-at-least-32-characters";
process.env.CORS_ORIGINS = "http://localhost:3000";
let mongo, server, app, base, cookie, viewerCookie, chatIo;
const sockets = [];

before(async () => {
  mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, args: ["--nounixsocket"] },
    binary: { version: "7.0.24" }
  });
  await mongoose.connect(mongo.getUri());
  app = createApp();
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const staffRole = await Role.create({ name: "Nhân viên", permissions: ["setting-manage"] });
  const viewerRole = await Role.create({ name: "Chỉ xem", permissions: ["tour-view"] });
  const staff = await Account.create({ fullName: "Nhân viên", email: "staff@example.com", password: "hash", role: staffRole.id, status: "active" });
  const viewer = await Account.create({ fullName: "Người xem", email: "viewer@example.com", password: "hash", role: viewerRole.id, status: "active" });
  const makeCookie = account => "token=" + jwt.sign({
    id: account.id, email: account.email, purpose: "login", tokenVersion: account.tokenVersion || 0
  }, process.env.JWT_SECRET);
  cookie = makeCookie(staff);
  viewerCookie = makeCookie(viewer);
  server = createServer(app);
  chatIo = attachChat(server, app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  base = "http://127.0.0.1:" + server.address().port;
});

after(async () => {
  for(const socket of sockets) socket.disconnect();
  if(chatIo) await new Promise(resolve => chatIo.close(resolve));
  await mongoose.disconnect();
  if(mongo) await mongo.stop();
});

const connect = options => new Promise((resolve, reject) => {
  const socket = io(base, { transports: ["websocket"], forceNew: true, reconnection: false, ...options });
  sockets.push(socket);
  socket.once("connect", () => resolve(socket));
  socket.once("connect_error", reject);
});

const nextMessage = socket => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("Không nhận được sự kiện chat.")), 5000);
  socket.once("chat:message", message => {
    clearTimeout(timer);
    resolve(message);
  });
});

test("Khách và nhân viên gửi nhận thời gian thực, lịch sử riêng và chống gửi trùng", async () => {
  await request(app).get("/api/v1/chat/messages").expect(401);
  await request(app).get("/api/v1/admin/chat/list").expect(401);
  await request(app).get("/api/v1/admin/chat/list").set("Cookie", viewerCookie).expect(403);
  const first = (await request(app).post("/api/v1/chat/session").send({ page: "/tour/test" }).expect(201)).body.data;
  const second = (await request(app).post("/api/v1/chat/session").send({ page: "/" }).expect(201)).body.data;
  const visitor = await connect({ auth: { visitorKey: first.visitorKey } });
  await connect({ auth: { visitorKey: second.visitorKey } });
  const staff = await connect({ extraHeaders: { Cookie: cookie } });
  await assert.rejects(connect({ extraHeaders: { Cookie: viewerCookie } }));
  const incoming = nextMessage(staff);
  const send = { text: "Tư vấn tour Đà Lạt", clientId: "1234567890123456" };
  const response = await request(app).post("/api/v1/chat/messages")
    .set("Authorization", "Bearer " + first.visitorKey).send(send).expect(200);
  assert.equal((await incoming).id, response.body.data.message.id);
  await request(app).post("/api/v1/chat/messages")
    .set("Authorization", "Bearer " + first.visitorKey).send(send).expect(200);
  const reply = nextMessage(visitor);
  await request(app).post("/api/v1/admin/chat/" + first.conversationId + "/messages")
    .set("Cookie", cookie).send({ text: "Em hỗ trợ ngay ạ", clientId: "abcdefghijklmnop" }).expect(200);
  assert.equal((await reply).sender, "staff");
  const history = await request(app).get("/api/v1/chat/messages")
    .set("Authorization", "Bearer " + first.visitorKey).expect(200);
  assert.equal(history.body.data.messages.length, 2);
  const isolated = await request(app).get("/api/v1/chat/messages")
    .set("Authorization", "Bearer " + second.visitorKey).expect(200);
  assert.equal(isolated.body.data.messages.length, 0);
  await request(app).post("/api/v1/chat/messages").set("Authorization", "Bearer " + first.visitorKey)
    .send({ text: " ", clientId: "abcdefghijklmnop" }).expect(400);
  const list = await request(app).get("/api/v1/admin/chat/list").set("Cookie", cookie).expect(200);
  assert.ok(list.body.data.conversations.some(item => item.id === first.conversationId));
  assert.equal(JSON.stringify(list.body).includes("visitorHash"), false);
});

const waitFor = async check => {
  for(let attempt = 0; attempt < 100; attempt++) {
    const result = await check();
    if(result) return result;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error("Hết thời gian chờ phân công.");
};

test("Phân công cho nhân viên online, chặn xem chéo và chuyển khi offline", async () => {
  for(const socket of sockets) socket.disconnect();
  await new Promise(resolve => setTimeout(resolve, 200));
  const role = await Role.create({ name: "Chat riêng", permissions: ["chat-serve"] });
  const makeAgent = async email => {
    const account = await Account.create({ fullName: email, email, password: "hash", role: role.id, status: "active" });
    const cookie = "token=" + jwt.sign({
      id: account.id, email, purpose: "login", tokenVersion: account.tokenVersion || 0
    }, process.env.JWT_SECRET);
    return { id: account.id, cookie };
  };
  const a = await makeAgent("agent-a@example.com");
  const b = await makeAgent("agent-b@example.com");
  const session = (await request(app).post("/api/v1/chat/session").send({ page: "/" }).expect(201)).body.data;
  await request(app).post("/api/v1/chat/messages").set("Authorization", "Bearer " + session.visitorKey)
    .send({ text: "Cần tư vấn", clientId: "1234567890abcdef" }).expect(200);
  const socketA = await connect({ extraHeaders: { Cookie: a.cookie } });
  const socketB = await connect({ extraHeaders: { Cookie: b.cookie } });
  const assignment = await waitFor(async () => {
    const list = await request(app).get("/api/v1/admin/chat/list").set("Cookie", cookie).expect(200);
    return list.body.data.conversations.find(item => item.id === session.conversationId && item.assignedTo);
  });
  const owner = assignment.assignedTo === a.id ? a : b;
  const other = owner === a ? b : a;
  await request(app).get("/api/v1/admin/chat/" + session.conversationId + "/messages")
    .set("Cookie", owner.cookie).expect(200);
  await request(app).get("/api/v1/admin/chat/" + session.conversationId + "/messages")
    .set("Cookie", other.cookie).expect(403);
  await request(app).post("/api/v1/admin/chat/" + session.conversationId + "/messages")
    .set("Cookie", other.cookie).send({ text: "Sai quyền", clientId: "1234567890abcdef" }).expect(403);
  (owner === a ? socketA : socketB).disconnect();
  await waitFor(async () => {
    const list = await request(app).get("/api/v1/admin/chat/list").set("Cookie", other.cookie).expect(200);
    return list.body.data.conversations.some(item => item.id === session.conversationId && item.assignedTo === other.id);
  });
  await request(app).patch("/api/v1/admin/chat/" + session.conversationId + "/close").set("Cookie", other.cookie).send({}).expect(200);
  await request(app).post("/api/v1/admin/chat/" + session.conversationId + "/messages")
    .set("Cookie", other.cookie).send({ text: "Đã đóng", clientId: "1234567890abcdef" }).expect(409);
  await request(app).post("/api/v1/chat/messages").set("Authorization", "Bearer " + session.visitorKey)
    .send({ text: "Tôi cần hỏi thêm", clientId: "abcdef1234567890" }).expect(200);
  socketA.disconnect();
  socketB.disconnect();
});

test("Tạo tài khoản demo và quyền chat trong MongoDB kiểm thử", async () => {
  const { execFile } = require("node:child_process");
  const { promisify } = require("node:util");
  const bcrypt = require("bcryptjs");
  const run = promisify(execFile);
  const env = {
    ...process.env, DATABASE: mongo.getUri(), NODE_ENV: "test", CHAT_DEMO_PASSWORD: "Demo-test-password-123"
  };
  await run(process.execPath, ["--import", "tsx", "scripts/seed-chat.js"], { cwd: require("node:path").resolve(__dirname, ".."), env });
  const account = await Account.findOne({ email: "staff.demo@tour.example.com" });
  assert.ok(account);
  assert.ok(await bcrypt.compare(env.CHAT_DEMO_PASSWORD, account.password));
  const role = await Role.findById(account.role);
  assert.deepEqual(role.permissions, ["chat-serve"]);
  const login = await request(app).post("/api/v1/admin/account/login")
    .send({ email: account.email, password: env.CHAT_DEMO_PASSWORD, rememberPassword: false }).expect(200);
  const demoCookie = login.headers["set-cookie"][0].split(";")[0];
  const landing = await request(app).get("/api/v1/admin").set("Cookie", demoCookie).expect(200);
  assert.equal(landing.body.redirect, "/admin/chat/list");
  await request(app).get("/api/v1/admin/chat/list").set("Cookie", demoCookie).expect(200);
  await request(app).get("/api/v1/admin/setting/list").set("Cookie", demoCookie).expect(403);
  await run(process.execPath, ["--import", "tsx", "scripts/seed-chat.js"], { cwd: require("node:path").resolve(__dirname, ".."), env });
  assert.equal(await Account.countDocuments({ email: account.email }), 1);
});

test("Thông báo vận hành chỉ đến tài khoản có quyền và không lộ thông tin khách", async () => {
  await assert.rejects(connect({ auth: { channel: "operations" }, extraHeaders: { Cookie: viewerCookie } }));
  const staff = await connect({ auth: { channel: "operations" }, extraHeaders: { Cookie: cookie } });
  const received = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Không nhận được thông báo.")), 5000);
    staff.once("operations:notification", message => { clearTimeout(timer); resolve(message); });
  });
  require("../helpers/operations.helper").publish(app, "created", { id: "test-id", code: "OD123", phone: "0901234567" });
  assert.deepEqual(await received, { kind: "created", id: "test-id", code: "OD123" });
});

test("Chat trên Functions phân phối theo heartbeat lưu trong MongoDB", async () => {
  const previous = process.env.VERCEL;
  process.env.VERCEL = "1";
  const serverlessApp = createApp();
  try {
    await request(serverlessApp).post("/api/v1/admin/chat/heartbeat").expect(401);
    await request(serverlessApp).post("/api/v1/admin/chat/heartbeat").set("Cookie", viewerCookie).expect(403);
    await request(serverlessApp).post("/api/v1/admin/chat/heartbeat").set("Cookie", cookie).expect(200);
    const session = (await request(serverlessApp).post("/api/v1/chat/session").send({ page: "/" }).expect(201)).body.data;
    await request(serverlessApp).post("/api/v1/chat/messages")
      .set("Authorization", "Bearer " + session.visitorKey)
      .send({ text: "Cần tư vấn", clientId: "serverless123456789" }).expect(200);
    const list = (await request(serverlessApp).get("/api/v1/admin/chat/list").set("Cookie", cookie).expect(200)).body.data.conversations;
    assert.ok(list.find(item => item.id === session.conversationId).assignedTo);
    await request(serverlessApp).post("/api/v1/admin/chat/" + session.conversationId + "/messages")
      .set("Cookie", cookie).send({ text: "Xin chào", clientId: "staff1234567890123" }).expect(200);
    const history = await request(serverlessApp).get("/api/v1/chat/messages")
      .set("Authorization", "Bearer " + session.visitorKey).expect(200);
    assert.equal(history.body.data.messages.length, 2);
  } finally {
    if(previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
  }
});
