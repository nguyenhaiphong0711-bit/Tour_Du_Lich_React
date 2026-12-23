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
