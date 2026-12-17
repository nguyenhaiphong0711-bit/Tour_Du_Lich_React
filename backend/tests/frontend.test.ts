import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { once } from "node:events";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { chromium } from "playwright";
import { createApp } from "../src/app";

const Tour = require("../models/tour.model");
const Category = require("../models/category.model");
const City = require("../models/city.model");
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const bcrypt = require("bcryptjs");
const permissions = require("../config/variable.config").permissionList.map((item: { value: string }) => item.value);
process.env.JWT_SECRET = "frontend-test-secret-with-at-least-32-characters";
process.env.CORS_ORIGINS = "http://127.0.0.1:3000";
const run = async () => {
const dbPath = await mkdtemp(path.join(process.cwd(), ".test-db-fe-"));
let mongo: MongoMemoryReplSet | undefined;
let frontend: ChildProcess | undefined;
let server: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: string[] = [];

try {
  mongo = await MongoMemoryReplSet.create({ instanceOpts: [{ dbPath }], replSet: { count: 1, args: ["--nounixsocket"] }, binary: { version: "7.0.24" } });
  console.log("Fixture MongoDB sẵn sàng");
  await mongoose.connect(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const category = await Category.create({ name: "Trong nước", status: "active", parent: "" });
  const city = await City.create({ name: "Hà Nội" });
  const tour = await Tour.create({ images: ["https://example.test/first.png", "https://example.test/second.png"], name: "Hành trình Hà Giang", category: category.id, status: "active", locations: [city.id], departureDate: new Date(Date.now() + 86400000 * 5), priceAdult: 1000000, priceNewAdult: 900000, stockAdult: 5, information: "<p>Khám phá miền đá.</p>", schedules: [{ title: "Ngày 1", description: "<p>Khởi hành</p>" }] });
  const role = await Role.create({ name: "Quản trị kiểm thử", permissions });
  await Account.create({ fullName: "Quản trị kiểm thử", email: "browser@example.com", password: await bcrypt.hash("Password@123", 10), status: "active", role: role.id });
  const uploadStorage = require("../helpers/cloudinary.helper").storage;
  uploadStorage._handleFile = (_req: unknown, file: { stream: NodeJS.ReadableStream; originalname: string }, callback: (error: unknown, result?: object) => void) => {
    file.stream.resume();
    file.stream.on("end", () => callback(null, { path: `https://example.test/${file.originalname}`, filename: file.originalname }));
  };
  server = createApp().listen(5000, "0.0.0.0");
  await once(server, "listening");
  console.log("API sẵn sàng");
  frontend = spawn(process.execPath, [path.resolve("../node_modules/next/dist/bin/next"), "start", "-p", "3000", "-H", "127.0.0.1"], { cwd: path.resolve("../frontend"), env: { ...process.env, API_INTERNAL_URL: "http://localhost:5000/api/v1" }, stdio: ["ignore", "pipe", "pipe"] });
  let frontendLog = "";
  let ready = false;
  frontend.stdout?.on("data", chunk => { frontendLog += String(chunk); });
  frontend.stderr?.on("data", chunk => { frontendLog += String(chunk); });
  for(let attempt = 0; attempt < 15; attempt++) {
    try {
      const response = await fetch("http://127.0.0.1:3000/admin/account/login", { signal: AbortSignal.timeout(2000) });
      if(response.ok) {
        ready = true;
        break;
      }
    } catch {}
    if(frontend.exitCode !== null) {
      throw new Error(frontendLog);
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if(!ready) {
    throw new Error(`Next chưa sẵn sàng: ${frontendLog}`);
  }
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  page.on("pageerror", error => errors.push(error.message));
  console.log("Kiểm tra trang chủ");
  await page.goto("http://127.0.0.1:3000/");
  await page.getByRole("heading", { name: "Mỗi hành trình, một câu chuyện mới." }).waitFor();
  await page.getByRole("link", { name: /Hành trình Hà Giang/ }).first().click();
  await page.getByRole("heading", { name: "Hành trình Hà Giang", exact: true, level: 1 }).waitFor();
  await page.getByRole("button", { name: "Thêm vào giỏ hàng" }).click();
  await page.getByLabel("Họ và tên", { exact: true }).fill("Khách trình duyệt");
  await page.getByLabel("Số điện thoại", { exact: true }).fill("0901234567");
  await page.getByRole("button", { name: "Xác nhận đặt tour" }).click();
  await page.waitForURL(/\/order\/success\?/);
  await page.getByText("Khách trình duyệt · 0901234567", { exact: true }).waitFor();
  assert.equal((await Tour.findById(tour.id)).stockAdult, 4);
  console.log("PASS: Next SSR → tour → giỏ hàng → API đặt đơn → xác nhận, trừ đúng một chỗ.");

  await page.goto("http://127.0.0.1:3000/admin/account/login");
  await page.getByLabel("Email", { exact: true }).fill("browser@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("Password@123");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("heading", { name: "Tổng quan", exact: true }).waitFor();
  await page.getByRole("link", { name: "Tour", exact: true }).click();
  await page.getByRole("link", { name: "Mở", exact: true }).first().click();
  await page.getByLabel("Tên", { exact: true }).fill("Hành trình Hà Giang cập nhật");
  await page.getByRole("textbox", { name: "Giới thiệu tour", exact: true }).fill("Nội dung được viết từ trình soạn thảo.");
  await page.locator(".gallery-item").nth(1).dragTo(page.locator(".gallery-item").nth(0));
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=", "base64");
  await page.getByLabel("Thêm ảnh bộ sưu tập", { exact: true }).setInputFiles({ name: "new.png", mimeType: "image/png", buffer: pixel });
  await page.getByRole("button", { name: "Đưa ảnh 3 ra trước", exact: true }).click();
  await page.getByRole("button", { name: "Thêm ngày", exact: true }).click();
  await page.getByLabel("Tiêu đề ngày", { exact: true }).nth(1).fill("Ngày 2: Trải nghiệm mới");
  await page.getByRole("textbox", { name: "Nội dung lịch trình 2", exact: true }).fill("Nội dung ngày thứ hai.");
  await page.getByRole("button", { name: "Đưa lịch trình 2 lên", exact: true }).click();
  await Promise.all([
    page.waitForResponse(response => response.url().includes(`/api/v1/admin/tour/edit/${tour.id}`) && response.request().method() === "GET"),
    page.getByRole("button", { name: "Lưu thông tin" }).click()
  ]);
  const updatedTour = await Tour.findById(tour.id);
  assert.equal(updatedTour.name, "Hành trình Hà Giang cập nhật");
  assert.match(updatedTour.information, /Nội dung được viết từ trình soạn thảo/);
  assert.deepEqual(Array.from(updatedTour.images), ["https://example.test/second.png", "https://example.test/new.png", "https://example.test/first.png"]);
  assert.equal(updatedTour.schedules[0].title, "Ngày 2: Trải nghiệm mới");
  assert.match(updatedTour.schedules[0].description, /Nội dung ngày thứ hai/);
  console.log("PASS: Rich text, thêm ảnh, giữ ảnh cũ và thứ tự ảnh/lịch trình được lưu đúng qua API.");
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await page.waitForURL(/\/admin\/account\/login/);
  console.log("PASS: Cookie qua Next proxy → đăng nhập → danh sách → sửa tour → đăng xuất.");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:3000/search");
  await page.getByRole("button", { name: "Tìm tour", exact: true }).waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false);
  assert.deepEqual(errors, []);
  console.log("PASS: Trang tìm kiếm mobile không tràn ngang, không có lỗi JavaScript.");
} catch(error) {
  console.error("Frontend test failed:", error);
  throw error;
} finally {
  await browser?.close();
  if(frontend && frontend.exitCode === null) {
    frontend.kill("SIGKILL");
  }
  if(server) {
    server.closeAllConnections();
    await new Promise<void>(resolve => server!.close(() => resolve()));
  }
  await mongoose.disconnect();
  await mongo?.stop();
  await rm(dbPath, { recursive: true, force: true });
}

};
run().catch(error => { console.error(error); process.exitCode = 1; });
