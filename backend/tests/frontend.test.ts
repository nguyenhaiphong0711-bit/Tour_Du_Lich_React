import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { chromium } from "playwright";
import { createApp } from "../src/app";
import { attachChat } from "../src/chat-socket";

const Tour = require("../models/tour.model");
const Category = require("../models/category.model");
const City = require("../models/city.model");
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const Order = require("../models/order.model");
const Payment = require("../models/payment.model");
const Coupon = require("../models/coupon.model");
const Contact = require("../models/contact.model");
const bcrypt = require("bcryptjs");
const permissions = require("../config/variable.config").permissionList.map(
  (item: { value: string }) => item.value,
);
process.env.JWT_SECRET = "frontend-test-secret-with-at-least-32-characters";
process.env.CORS_ORIGINS = "http://127.0.0.1:3000";
const run = async () => {
  const dbPath = await mkdtemp(path.join(process.cwd(), ".test-db-fe-"));
  let mongo: MongoMemoryReplSet | undefined;
  let frontend: ChildProcess | undefined;
  let server: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;
  let chatIo: ReturnType<typeof attachChat> | undefined;
  let legacyServer:
    | ReturnType<ReturnType<typeof createApp>["listen"]>
    | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  const errors: string[] = [];
  const hydrationWarnings: string[] = [];

  try {
    mongo = await MongoMemoryReplSet.create({
      instanceOpts: [{ dbPath }],
      replSet: { count: 1, args: ["--nounixsocket"] },
      binary: { version: "7.0.24" },
    });
    console.log("Fixture MongoDB sẵn sàng");
    await mongoose.connect(mongo.getUri());
    await Promise.all(
      Object.values(mongoose.models).map((model) => model.init()),
    );
    await Contact.create([
      { email: "contact-a@example.com" },
      { email: "contact-b@example.com" },
    ]);
    const category = await Category.create({
      name: "Trong nước",
      status: "active",
      parent: "",
    });
    await Category.insertMany(
      Array.from({ length: 14 }, (_, index) => ({
        name: `DM kiểm thử ${String(index + 1).padStart(2, "0")}`,
        slug: `dm-kiem-thu-${index + 1}`,
        status: "inactive",
        parent: "",
        position: index + 1,
      })),
    );
    const city = await City.create({ name: "Hà Nội" });
    const tour = await Tour.create({
      images: [
        "https://example.test/first.png",
        "https://example.test/second.png",
      ],
      name: "Hành trình Hà Giang",
      category: category.id,
      status: "active",
      locations: [city.id],
      departureDate: new Date(Date.now() + 86400000 * 5),
      priceAdult: 1000000,
      priceNewAdult: 900000,
      stockAdult: 5,
      information: "<p>Khám phá miền đá.</p>",
      schedules: [{ title: "Ngày 1", description: "<p>Khởi hành</p>" }],
    });
    const otherTour = await Tour.create({
      name: "Hành trình dự phòng",
      category: category.id,
      status: "active",
      locations: [city.id],
      departureDate: new Date(Date.now() + 86400000 * 5),
      priceAdult: 500000,
      priceNewAdult: 500000,
      stockAdult: 10,
    });
    const trashedTour = await Tour.create({
      name: "Tour thùng rác kiểm thử",
      deleted: true,
    });
    await Coupon.create({
      code: "HELLO10",
      percent: 10,
      minTotal: 0,
      maxDiscount: 0,
      expiresAt: new Date(Date.now() + 86400000),
      status: "active",
    });
    const reviewOrder = await Order.create({
      code: "OD-REVIEW-TEST",
      fullName: "Khách đối soát",
      phone: "0909999999",
      items: [
        {
          tourId: tour.id,
          locationFrom: city.id,
          cityName: "Hà Nội",
          name: tour.name,
          quantityAdult: 1,
          quantityChildren: 0,
          quantityBaby: 0,
          priceNewAdult: 900000,
        },
      ],
      subTotal: 900000,
      total: 900000,
      paymentMethod: "vnpay",
      paymentStatus: "paid",
      status: "cancel",
      stockReleased: true,
      paymentReview: true,
      createdAt: new Date("2026-01-01T10:00:00Z"),
    });
    await Payment.create({
      reference: "REVIEWTX123",
      orderId: reviewOrder.id,
      provider: "vnpay",
      amount: 900000,
      status: "paid",
      providerTransaction: "VNP-TEST-001",
    });
    const viewerRole = await Role.create({
      name: "Chỉ xem đơn hàng",
      permissions: ["order-view"],
    });
    await Account.create({
      fullName: "Người xem",
      email: "viewer@example.com",
      password: await bcrypt.hash("Password@123", 10),
      status: "active",
      role: viewerRole.id,
    });
    const role = await Role.create({ name: "Quản trị kiểm thử", permissions });
    const adminAccount = await Account.create({
      fullName: "Quản trị kiểm thử",
      email: "browser@example.com",
      password: await bcrypt.hash("Password@123", 10),
      status: "active",
      role: role.id,
    });
    await Tour.updateOne({ _id: tour.id }, { createdBy: adminAccount.id });
    const uploadStorage = require("../helpers/cloudinary.helper").storage;
    uploadStorage._handleFile = (
      _req: unknown,
      file: { stream: NodeJS.ReadableStream; originalname: string },
      callback: (error: unknown, result?: object) => void,
    ) => {
      file.stream.resume();
      file.stream.on("end", () =>
        callback(null, {
          path: `https://example.test/${file.originalname}`,
          filename: file.originalname,
        }),
      );
    };
    let latestOtp = "";
    require("../helpers/mail.helper").sendMail = async (
      _email: string,
      _title: string,
      content: string,
    ) => {
      latestOtp = content.match(/>([0-9]{6})<\//)?.[1] || "";
    };
    const apiApp = createApp();
    server = apiApp.listen(5000, "0.0.0.0");
    chatIo = attachChat(server, apiApp);
    await once(server, "listening");
    legacyServer = require("../app").listen(5001, "0.0.0.0");
    await once(legacyServer!, "listening");
    console.log("API và bản Pug đối chiếu sẵn sàng");
    frontend = spawn(
      process.execPath,
      [
        path.resolve("../node_modules/next/dist/bin/next"),
        process.env.FRONTEND_TEST_MODE === "production" ? "start" : "dev",
        "-p",
        "3000",
        "-H",
        "127.0.0.1",
      ],
      {
        cwd: path.resolve("../frontend"),
        env: {
          ...process.env,
          API_INTERNAL_URL: "http://localhost:5000/api/v1",
          NEXT_PUBLIC_TINYMCE_LICENSE_KEY: "gpl",
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let frontendLog = "";
    let ready = false;
    frontend.stdout?.on("data", (chunk) => {
      frontendLog += String(chunk);
    });
    frontend.stderr?.on("data", (chunk) => {
      frontendLog += String(chunk);
    });
    for (let attempt = 0; attempt < 15; attempt++) {
      try {
        const response = await fetch(
          "http://127.0.0.1:3000/admin/account/login",
          { signal: AbortSignal.timeout(2000) },
        );
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {}
      if (frontend.exitCode !== null) {
        throw new Error(frontendLog);
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!ready) {
      throw new Error(`Next chưa sẵn sàng: ${frontendLog}`);
    }
    browser = await chromium.launch({
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
      headless: true,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage();
    // Dùng tài nguyên TinyMCE đã cài để kiểm thử không phụ thuộc Tiny Cloud.
    const tinyRoot = path.dirname(require.resolve("tinymce/package.json"));
    await page.context().route("https://cdn.tiny.cloud/**", async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      const asset = pathname.match(/\/tinymce\/[^/]+\/(.+)$/)?.[1];
      const target = asset
        ? path.resolve(tinyRoot, decodeURIComponent(asset))
        : "";
      if (!target || !target.startsWith(tinyRoot + path.sep)) {
        await route.fulfill({ status: 404 });
        return;
      }
      try {
        const body = await readFile(target);
        const extension = path.extname(target);
        const contentType =
          extension === ".js"
            ? "application/javascript"
            : extension === ".css"
              ? "text/css"
              : extension === ".woff2"
                ? "font/woff2"
                : extension === ".svg"
                  ? "image/svg+xml"
                  : "application/octet-stream";
        await route.fulfill({
          body,
          contentType,
          headers: { "access-control-allow-origin": "*" },
        });
      } catch {
        await route.fulfill({ status: 404 });
      }
    });
    page.setDefaultTimeout(45000);
    page.setDefaultNavigationTimeout(45000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page
      .context()
      .route("https://fonts.googleapis.com/**", (route) => route.abort());
    await page
      .context()
      .route("https://sp.tinymce.com/**", (route) =>
        route.fulfill({ status: 204 }),
      );
    page.on("pageerror", (error) => errors.push(error.stack || String(error)));
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        /hydrat|didn.t match|server.rendered HTML/i.test(message.text())
      ) {
        hydrationWarnings.push(message.text());
      }
    });
    console.log("Kiểm tra trang chủ");
    await page.goto("http://127.0.0.1:3000/");
    await page
      .getByRole("heading", { name: /Một hành trình mới đang chờ bạn/ })
      .waitFor();
    await page.getByRole("button", { name: "Mở chat tư vấn" }).click();
    await page
      .getByRole("textbox", { name: "Tin nhắn" })
      .fill("Tư vấn Hà Giang giúp tôi");
    await page.getByRole("button", { name: "Gửi", exact: true }).click();
    await page.getByText("Tư vấn Hà Giang giúp tôi").waitFor();
    const chatContext = await browser.newContext();
    const staffLogin = await chatContext.request.post(
      "http://127.0.0.1:3000/api/v1/admin/account/login",
      {
        data: {
          email: "browser@example.com",
          password: "Password@123",
          rememberPassword: false,
        },
      },
    );
    assert.equal(staffLogin.status(), 200);
    const chatPage = await chatContext.newPage();
    await chatPage.goto("http://127.0.0.1:3000/admin/chat/list");
    await chatPage
      .getByRole("button", { name: /Tư vấn Hà Giang giúp tôi/ })
      .click();
    await chatPage
      .getByRole("textbox", { name: "Trả lời khách hàng" })
      .fill("Em gửi lịch trình ngay ạ");
    await chatPage.getByRole("button", { name: "Gửi", exact: true }).click();
    await page
      .getByText("Em gửi lịch trình ngay ạ")
      .waitFor({ timeout: 10000 });
    await page.getByRole("button", { name: "Thu nhỏ chat" }).click();
    await chatContext.close();
    console.log("PASS: Khách và nhân viên trao đổi chat trên hai trình duyệt.");

    await page.evaluate(
      ({ tourId, locationFrom }) =>
        localStorage.setItem(
          "tour-cart",
          JSON.stringify([
            {
              tourId,
              locationFrom,
              quantityAdult: 1,
              quantityChildren: 0,
              quantityBaby: 0,
              checked: false,
            },
          ]),
        ),
      { tourId: otherTour.id, locationFrom: city.id },
    );
    await page
      .getByRole("link", { name: /Hành trình Hà Giang/ })
      .first()
      .click();
    await page
      .getByRole("heading", {
        name: "Hành trình Hà Giang",
        exact: true,
        level: 1,
      })
      .waitFor();
    await page.getByRole("button", { name: "Ảnh sau", exact: true }).click();
    assert.match(
      (await page
        .locator(".tour-gallery .inner-images-main img")
        .getAttribute("src")) || "",
      /second.png/,
    );
    await page.getByRole("button", { name: "Thêm vào giỏ hàng" }).click();
    await page
      .getByLabel("Người lớn - Hành trình Hà Giang", { exact: true })
      .fill("2");
    await page.getByLabel("Mã giảm giá", { exact: true }).fill("HELLO10");
    await Promise.all([
      page.waitForResponse((response) =>
        response.url().includes("/api/v1/cart/coupon"),
      ),
      page.getByRole("button", { name: "Áp dụng mã", exact: true }).click(),
    ]);
    await page
      .getByTestId("cart-discount")
      .filter({ hasText: "180.000" })
      .waitFor();
    assert.equal(
      (await page.getByTestId("cart-discount").textContent())?.replace(
        /\D/g,
        "",
      ),
      "180000",
    );
    assert.equal(
      (await page.getByTestId("cart-total").textContent())?.replace(/\D/g, ""),
      "1620000",
    );

    // Giữ một phản hồi coupon cũ rồi thay đổi giỏ; phản hồi cũ không được áp lại.
    await page
      .getByLabel("Người lớn - Hành trình Hà Giang", { exact: true })
      .fill("1");
    let releaseQuote!: () => void;
    let quoteDone!: () => void;
    const quoteGate = new Promise<void>((resolve) => {
      releaseQuote = resolve;
    });
    const finishedQuote = new Promise<void>((resolve) => {
      quoteDone = resolve;
    });
    await page.route("**/api/v1/cart/coupon", async (route) => {
      try {
        const response = await route.fetch();
        await quoteGate;
        await route.fulfill({ response }).catch(() => {});
      } finally {
        quoteDone();
      }
    });
    await Promise.all([
      page.waitForRequest((request) =>
        request.url().includes("/api/v1/cart/coupon"),
      ),
      page.getByRole("button", { name: "Áp dụng mã", exact: true }).click(),
    ]);
    await page
      .getByLabel("Người lớn - Hành trình Hà Giang", { exact: true })
      .fill("3");
    releaseQuote();
    await finishedQuote;
    await page.unroute("**/api/v1/cart/coupon");
    assert.equal(
      (await page.getByTestId("cart-discount").textContent())?.replace(
        /\D/g,
        "",
      ),
      "0",
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Xác nhận đặt tour", exact: true })
        .isDisabled(),
      true,
    );
    await page
      .getByLabel("Người lớn - Hành trình Hà Giang", { exact: true })
      .fill("2");
    await Promise.all([
      page.waitForResponse((response) =>
        response.url().includes("/api/v1/cart/coupon"),
      ),
      page.getByRole("button", { name: "Áp dụng mã", exact: true }).click(),
    ]);
    await page
      .getByLabel("Họ và tên", { exact: true })
      .fill("Khách trình duyệt");
    await page.getByLabel("Số điện thoại", { exact: true }).fill("0901234567");
    await page.getByRole("button", { name: "Xác nhận đặt tour" }).click();
    await page.waitForURL(/\/account\?mode=signin&returnTo=%2Fcart/);
    assert.equal(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem("tour-cart") || "[]").length,
      ),
      2,
    );
    await page
      .getByRole("button", { name: "Tạo tài khoản", exact: true })
      .click();
    await page.getByLabel("Họ tên", { exact: true }).fill("Khách trình duyệt");
    await page
      .getByLabel("Email", { exact: true })
      .fill("customer-checkout@example.com");
    await page.getByRole("button", { name: "Gửi mã OTP đăng ký" }).click();
    await page.getByLabel("Mã xác minh").waitFor();
    await page.getByLabel("Mã xác minh").fill(latestOtp);
    await page
      .getByRole("button", { name: "Xác nhận và tạo tài khoản" })
      .click();
    await page.waitForURL(/\/cart$/);
    await page
      .getByLabel("Họ và tên", { exact: true })
      .fill("Khách trình duyệt");
    await page.getByLabel("Số điện thoại", { exact: true }).fill("0901234567");
    await page.getByRole("button", { name: "Xác nhận đặt tour" }).click();
    await page.waitForURL(/\/order\/success\?/);
    await page
      .getByText("Tên khách hàng: Khách trình duyệt", { exact: true })
      .waitFor();
    assert.equal((await Tour.findById(tour.id)).stockAdult, 3);
    assert.equal((await Tour.findById(otherTour.id)).stockAdult, 10);
    const createdOrder = await Order.findOne({ fullName: "Khách trình duyệt" });
    assert.equal(createdOrder.items.length, 1);
    assert.equal(createdOrder.items[0].quantityAdult, 2);
    assert.equal(createdOrder.total, 1620000);
    const remainingCart = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("tour-cart") || "[]"),
    );
    assert.equal(remainingCart.length, 1);
    assert.equal(remainingCart[0].tourId, otherTour.id);
    assert.equal(remainingCart[0].checked, false);
    console.log(
      "PASS: Sửa số lượng, chọn riêng tour, xem coupon, hủy phản hồi cũ và giữ tour chưa đặt.",
    );
    console.log(
      "PASS: Next SSR → tour → giỏ hàng → API đặt đơn → xác nhận, trừ đúng số chỗ đã chọn.",
    );

    await page.goto("http://127.0.0.1:3000/admin/account/login");
    const loginReferenceContext = await browser.newContext({
      javaScriptEnabled: false,
      reducedMotion: "reduce",
    });
    await loginReferenceContext.route(
      "https://fonts.googleapis.com/**",
      (route) => route.abort(),
    );
    const loginReference = await loginReferenceContext.newPage();
    await loginReference.goto("http://127.0.0.1:5001/admin/account/login");
    for (const selector of [
      ".form-account",
      'input[name="email"]',
      'input[name="password"]',
    ]) {
      const expected = await loginReference.locator(selector).boundingBox();
      const actual = await page.locator(selector).boundingBox();
      assert.ok(expected && actual);
      for (const key of ["x", "y", "width", "height"] as const) {
        assert.ok(
          Math.abs(expected[key] - actual[key]) <= 2,
          `Đăng nhập ${selector} ${key}: ${expected[key]} / ${actual[key]}`,
        );
      }
    }
    await loginReferenceContext.close();
    await page.getByLabel("Email", { exact: true }).fill("browser@example.com");
    await page.getByLabel("Mật khẩu", { exact: true }).fill("Password@123");
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page
      .getByRole("heading", { name: "Tổng quan", exact: true })
      .waitFor();
    const crudReferenceContext = await browser.newContext({
      javaScriptEnabled: false,
      reducedMotion: "reduce",
    });
    await crudReferenceContext.addCookies(await page.context().cookies());
    await crudReferenceContext.route(
      "https://fonts.googleapis.com/**",
      (route) => route.abort(),
    );
    const crudReference = await crudReferenceContext.newPage();
    for (const route of ["category/list", "tour/list", "order/list"]) {
      await page.goto(`http://127.0.0.1:3000/admin/${route}`);
      await page.locator(".list-panel table tbody tr").first().waitFor();
      await crudReference.goto(`http://127.0.0.1:5001/admin/${route}`);
      await page.screenshot({
        path: path.join(tmpdir(), `crud-next-${route.split("/")[0]}.png`),
        fullPage: true,
      });
      await crudReference.screenshot({
        path: path.join(tmpdir(), `crud-original-${route.split("/")[0]}.png`),
        fullPage: true,
      });
      const selectors = [
        ".sider",
        ".header",
        ".table-toolbar",
        ".inner-search",
        ".toolbar-filters > select:first-child",
        ".filter-reset",
        ".section-7",
      ];
      if (route === "tour/list") {
        selectors.push(".toolbar-filters > select:nth-child(2)");
      }
      if (route !== "order/list") {
        selectors.push(
          ".bulk-toolbar",
          ".inner-change-status select",
          ".inner-change-status button",
        );
      }
      for (const selector of selectors) {
        const expected = await crudReference.locator(selector).boundingBox();
        const actual = await page.locator(selector).boundingBox();
        assert.ok(expected && actual, `${route} ${selector}`);
        for (const key of ["x", "y", "width", "height"] as const) {
          // Bộ lọc nâng cao của đơn hàng giữ thêm một popover, thanh gốc vẫn cùng chiều cao/vị trí.
          if (
            route === "order/list" &&
            selector === ".toolbar-filters > select:first-child" &&
            key === "x"
          ) {
            continue;
          }
          assert.ok(
            Math.abs(expected[key] - actual[key]) <= 2,
            `${route} ${selector} ${key}: gốc=${expected[key]}, Next=${actual[key]}`,
          );
        }
      }
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        route,
      );
      const sidebar = await page.locator("#admin-sidebar").boundingBox();
      assert.ok(
        sidebar && sidebar.x === 0 && sidebar.width > 200,
        `Sidebar phải hiện ở ${route}`,
      );
    }
    for (const route of [
      "user/list",
      "contact/list",
      "setting/account-admin/list",
      "setting/role/list",
      "tour/trash",
      "coupon/list",
    ]) {
      await page.goto(`http://127.0.0.1:3000/admin/${route}`);
      await page.locator(".legacy-admin-list table tbody tr").first().waitFor();
      await crudReference.goto(`http://127.0.0.1:5001/admin/${route}`);
      const selectors = [".sider", ".header", ".section-7"];
      if (route !== "coupon/list") {
        selectors.push(".section-5 .inner-search");
      } else {
        selectors.push(".section-8");
      }
      for (const selector of selectors) {
        if ((await crudReference.locator(selector).count()) === 0) {
          continue;
        }
        const expected = await crudReference.locator(selector).boundingBox();
        const actual = await page.locator(selector).boundingBox();
        assert.ok(expected && actual, `${route} ${selector}`);
        for (const key of ["x", "y", "width", "height"] as const) {
          assert.ok(
            Math.abs(expected[key] - actual[key]) <= 2,
            `${route} ${selector} ${key}: gốc=${expected[key]}, Next=${actual[key]}`,
          );
        }
      }
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        route,
      );
    }
    await crudReferenceContext.close();
    await page.goto(
      "http://127.0.0.1:3000/admin/category/list?keyword=DM+ki%E1%BB%83m+th%E1%BB%AD",
    );
    await page.getByLabel("Chọn trang", { exact: true }).selectOption("2");
    await page.waitForURL((url) => url.searchParams.get("page") === "2");
    await page
      .getByText("Hiển thị 13–14 / 14 bản ghi", { exact: true })
      .waitFor();
    assert.match(page.url(), /keyword=/);
    await page.getByLabel("Chọn tất cả bản ghi", { exact: true }).check();
    await page
      .getByLabel("Thao tác hàng loạt", { exact: true })
      .selectOption("active");
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().includes("/api/v1/admin/category/list") &&
          response.request().method() === "GET",
      ),
      page.getByRole("button", { name: "Áp dụng", exact: true }).click(),
    ]);
    await page
      .getByText("Hiển thị 13–14 / 14 bản ghi", { exact: true })
      .waitFor();
    assert.equal(
      await Category.countDocuments({ name: /^DM kiểm thử/, status: "active" }),
      2,
    );
    await page.getByLabel("Chọn tất cả bản ghi", { exact: true }).check();
    await page
      .getByLabel("Thao tác hàng loạt", { exact: true })
      .selectOption("inactive");
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().includes("/api/v1/admin/category/list") &&
          response.request().method() === "GET",
      ),
      page.getByRole("button", { name: "Áp dụng", exact: true }).click(),
    ]);
    await page
      .getByText("Hiển thị 13–14 / 14 bản ghi", { exact: true })
      .waitFor();
    assert.equal(
      await Category.countDocuments({ name: /^DM kiểm thử/, status: "active" }),
      0,
    );
    await page.goto(
      "http://127.0.0.1:3000/admin/category/list?keyword=DM+ki%E1%BB%83m+th%E1%BB%AD&page=999",
    );
    await page
      .getByText("Hiển thị 13–14 / 14 bản ghi", { exact: true })
      .waitFor();
    assert.equal(
      await page.getByLabel("Chọn trang", { exact: true }).inputValue(),
      "2",
    );
    await page
      .getByLabel("Trạng thái", { exact: true })
      .selectOption("inactive");
    await page.waitForURL(
      (url) =>
        url.searchParams.get("status") === "inactive" &&
        !url.searchParams.has("page"),
    );
    await page
      .getByText("Hiển thị 1–12 / 14 bản ghi", { exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Xóa bộ lọc", exact: true }).click();
    await page.waitForURL((url) => !url.search);
    await page
      .getByText("Hiển thị 1–12 / 15 bản ghi", { exact: true })
      .waitFor();
    await page.goto(
      "http://127.0.0.1:3000/admin/category/list?keyword=khong-co-ket-qua",
    );
    await page.getByText("Hiển thị 0–0 / 0 bản ghi", { exact: true }).waitFor();
    assert.equal(
      await page.getByLabel("Chọn trang", { exact: true }).count(),
      0,
    );
    console.log(
      "PASS: CRUD khớp thanh lọc/thao tác/phân trang và sidebar bản gốc; phân trang nhiều trang, trang rỗng và thao tác hàng loạt.",
    );
    await page.getByRole("link", { name: "Quản lý tour", exact: true }).click();
    await page.waitForURL(/\/admin\/tour\/list/);
    await page.getByLabel("Danh mục", { exact: true }).waitFor();
    await page.getByLabel("Từ khóa", { exact: true }).fill("Hà Giang");
    await page.getByLabel("Trạng thái", { exact: true }).selectOption("active");
    await page.waitForURL((url) => url.searchParams.get("status") === "active");
    await page
      .getByLabel("Danh mục", { exact: true })
      .selectOption(category.id);
    await page.waitForURL(
      (url) => url.searchParams.get("category") === category.id,
    );
    await page.locator(".filter-more > summary").click();
    await page
      .getByLabel("Người tạo", { exact: true })
      .selectOption(adminAccount.id);
    await page
      .getByRole("button", { name: "Áp dụng bộ lọc", exact: true })
      .click();
    await page.waitForURL(
      (url) => url.searchParams.get("createdBy") === adminAccount.id,
    );
    await page.getByRole("link", { name: "Mở", exact: true }).first().click();
    await page
      .getByLabel("Tên", { exact: true })
      .fill("Hành trình Hà Giang cập nhật");
    const informationEditor = page
      .frameLocator("iframe.tox-edit-area__iframe")
      .first()
      .getByRole("textbox", { name: "Giới thiệu tour", exact: true });
    await informationEditor.fill("Nội dung được viết từ trình soạn thảo.");
    await informationEditor.press("Control+a");
    await informationEditor.press("Control+b");
    await page
      .locator(".tox-tinymce")
      .first()
      .getByRole("button", { name: "Align center", exact: true })
      .click();
    assert.equal(
      await informationEditor.evaluate(
        (element) => getComputedStyle(element).fontFamily,
      ),
      '"Times New Roman", Times, serif',
    );
    await page
      .locator(".document-editor")
      .first()
      .screenshot({ path: "/tmp/tinymce-restored.png" });
    await page
      .getByRole("button", { name: "Kéo ảnh 2", exact: true })
      .dragTo(page.locator(".gallery-item").nth(0), {
        targetPosition: { x: 20, y: 20 },
      });
    await page
      .locator(
        '.gallery-item:first-child > img[src="https://example.test/second.png"]',
      )
      .waitFor();
    const pixel = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=",
      "base64",
    );
    await informationEditor.press("ArrowRight");
    await page
      .locator(".tox-tinymce")
      .first()
      .getByRole("button", { name: "Insert/edit image", exact: true })
      .click();
    await page.getByRole("tab", { name: "Upload", exact: true }).click();
    const inlineUpload = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v1/admin/upload/image") &&
        response.request().method() === "POST",
    );
    await page
      .locator('.tox-dialog input[type="file"]')
      .setInputFiles({
        name: "inline.png",
        mimeType: "image/png",
        buffer: pixel,
      });
    const inlineImageUrl = (await (await inlineUpload).json()).location;
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save", exact: true })
      .click();
    assert.equal(
      await informationEditor.locator("img").getAttribute("src"),
      inlineImageUrl,
    );
    await page
      .getByLabel("Thêm ảnh bộ sưu tập", { exact: true })
      .setInputFiles({ name: "new.png", mimeType: "image/png", buffer: pixel });
    await page
      .getByRole("button", { name: "Đưa ảnh 3 ra trước", exact: true })
      .click();
    await page.getByRole("button", { name: "Thêm ngày", exact: true }).click();
    await page
      .getByLabel("Tiêu đề ngày", { exact: true })
      .nth(1)
      .fill("Ngày 2: Trải nghiệm mới");
    await page
      .frameLocator("iframe.tox-edit-area__iframe")
      .nth(2)
      .getByRole("textbox", { name: "Nội dung lịch trình 2", exact: true })
      .fill("Nội dung ngày thứ hai.");
    await page
      .getByRole("button", { name: "Đưa lịch trình 2 lên", exact: true })
      .click();
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().includes(`/api/v1/admin/tour/edit/${tour.id}`) &&
          response.request().method() === "GET",
      ),
      page.getByRole("button", { name: "Lưu thông tin" }).click(),
    ]);
    const updatedTour = await Tour.findById(tour.id);
    assert.equal(updatedTour.name, "Hành trình Hà Giang cập nhật");
    assert.match(
      updatedTour.information,
      /Nội dung được viết từ trình soạn thảo/,
    );
    assert.match(updatedTour.information, /text-align:center/);
    assert.match(updatedTour.information, /<strong>/);
    assert.ok(updatedTour.information.includes(inlineImageUrl));
    assert.doesNotMatch(updatedTour.information, /blob:|data:image/);
    assert.deepEqual(Array.from(updatedTour.images), [
      "https://example.test/second.png",
      "https://example.test/new.png",
      "https://example.test/first.png",
    ]);
    assert.equal(updatedTour.schedules[0].title, "Ngày 2: Trải nghiệm mới");
    assert.match(updatedTour.schedules[0].description, /Nội dung ngày thứ hai/);
    console.log(
      "PASS: Rich text, thêm ảnh, giữ ảnh cũ và thứ tự ảnh/lịch trình được lưu đúng qua API.",
    );
    await page.getByRole("link", { name: "Đơn đặt tour", exact: true }).click();
    await page.waitForURL(/\/admin\/order\/list/);
    await page.locator(".list-panel table").waitFor();
    await page.getByLabel("Trạng thái", { exact: true }).selectOption("cancel");
    await page.waitForURL((url) => url.searchParams.get("status") === "cancel");
    await page.locator(".filter-more > summary").click();
    await page.getByLabel("Thanh toán", { exact: true }).selectOption("paid");
    await page.getByLabel("Phương thức", { exact: true }).selectOption("vnpay");
    await page.getByLabel("Đối soát", { exact: true }).selectOption("true");
    await page.getByLabel("Ngày tạo từ", { exact: true }).fill("2026-01-01");
    await page.getByLabel("Ngày tạo đến", { exact: true }).fill("2026-01-01");
    await page
      .getByRole("button", { name: "Áp dụng bộ lọc", exact: true })
      .click();
    await page.waitForURL(
      (url) => url.searchParams.get("paymentReview") === "true",
    );
    await page.getByRole("link", { name: "Mở", exact: true }).click();
    await page
      .getByRole("heading", {
        name: "Lịch sử giao dịch trực tuyến",
        exact: true,
      })
      .waitFor();
    await page.getByText("VNP-TEST-001", { exact: true }).waitFor();
    assert.equal(
      await page
        .getByLabel("Phương thức thanh toán", { exact: true })
        .isDisabled(),
      true,
    );
    assert.equal(
      await page.getByLabel("Thanh toán", { exact: true }).isDisabled(),
      true,
    );
    assert.equal(await page.locator(".main").getByRole("alert").count(), 1);
    console.log(
      "PASS: Bộ lọc tour/đơn hàng và thông tin đối soát, lịch sử giao dịch, khóa thanh toán trực tuyến.",
    );

    await page.goto("http://127.0.0.1:3000/admin/tour/trash");
    page.once("dialog", (dialog) => dialog.accept());
    await Promise.all([
      page.waitForResponse((response) =>
        response.url().includes(`/api/v1/admin/tour/destroy/${trashedTour.id}`),
      ),
      page.getByRole("button", { name: "Xóa vĩnh viễn", exact: true }).click(),
    ]);
    assert.equal(await Tour.exists({ _id: trashedTour.id }), null);
    // Rà các màn quản trị còn lại bằng tài khoản và dữ liệu tạm.
    for (const route of [
      "category/list",
      "category/create",
      `category/edit/${category.id}`,
      "user/list",
      "contact/list",
      "coupon/list",
      "setting/list",
      "setting/website-info",
      "setting/branding",
      "setting/account-admin/list",
      "setting/account-admin/create",
      `setting/account-admin/edit/${adminAccount.id}`,
      "setting/role/list",
      "setting/role/create",
      `setting/role/edit/${role.id}`,
      "profile/edit",
      "profile/change-password",
      "tour/create",
    ]) {
      await page.goto(`http://127.0.0.1:3000/admin/${route}`);
      await page.locator(".original-admin .main h1").waitFor();
      assert.equal(
        await page.locator(".original-admin .main .error").count(),
        0,
        `Lỗi tại ${route}`,
      );
    }
    await page.goto("http://127.0.0.1:3000/admin/setting/account-admin/create");
    await page.getByLabel("Họ và tên", { exact: true }).fill("Thành viên mới");
    await page
      .getByLabel("Email", { exact: true })
      .fill("new-member@example.com");
    await page.getByLabel("Điện thoại", { exact: true }).fill("0907777777");
    await page
      .getByLabel("Nhóm quyền", { exact: true })
      .selectOption(viewerRole.id);
    await page
      .getByLabel("Trạng thái", { exact: true })
      .selectOption("initial");
    await page
      .getByLabel("Mật khẩu (để trống khi giữ nguyên)", { exact: true })
      .fill("Password@123");
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith("/admin/setting/account-admin/create") &&
          response.request().method() === "POST",
      ),
      page.getByRole("button", { name: "Lưu thông tin", exact: true }).click(),
    ]);
    const member = await Account.findOne({ email: "new-member@example.com" });
    assert.equal(member?.status, "initial");
    await page.goto(
      "http://127.0.0.1:3000/admin/setting/account-admin/list?status=initial",
    );
    await page
      .getByRole("cell", { name: "new-member@example.com", exact: true })
      .waitFor();
    await page.goto("http://127.0.0.1:3000/admin/profile/edit");
    assert.equal(
      await page
        .getByLabel("Chức vụ", { exact: true })
        .getAttribute("readonly"),
      "",
    );
    assert.equal(
      await page.getByLabel("Nhóm quyền", { exact: true }).inputValue(),
      role.name,
    );
    // So sánh kích thước/bố cục với template Pug giữ nguyên từ repo gốc.
    const referenceContext = await browser.newContext({
      javaScriptEnabled: false,
      reducedMotion: "reduce",
    });
    await referenceContext.addCookies(await page.context().cookies());
    await referenceContext.route("https://fonts.googleapis.com/**", (route) =>
      route.abort(),
    );
    const referencePage = await referenceContext.newPage();
    await referencePage.goto("http://127.0.0.1:5001/admin/profile/edit");
    await referencePage.locator('input[name="fullName"]').waitFor();
    for (const selector of [
      ".sider",
      ".header",
      ".main",
      ".section-8",
      'input[name="fullName"]',
      'input[name="email"]',
      'input[name="phone"]',
      "#positionCompany",
    ]) {
      const expected = await referencePage.locator(selector).boundingBox();
      const actual = await page.locator(selector).boundingBox();
      assert.ok(expected && actual, selector);
      for (const key of ["x", "y", "width"] as const) {
        assert.ok(
          Math.abs(expected[key] - actual[key]) <= 2,
          `${selector} ${key}: gốc=${expected[key]}, Next=${actual[key]}`,
        );
      }
    }
    assert.equal(
      await page.locator(".original-client").count(),
      0,
      "Admin không được ghép header/footer của khách",
    );
    await page.screenshot({
      path: path.join(tmpdir(), "tour-next-profile.png"),
      fullPage: true,
    });
    await referencePage.screenshot({
      path: path.join(tmpdir(), "tour-original-profile.png"),
      fullPage: true,
    });
    await referenceContext.close();
    console.log(
      "PASS: Bố cục sidebar/header/nội dung và các trường hồ sơ khớp bản Pug gốc trong sai số 2px.",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole("button", { name: "Thu gọn hoặc mở menu", exact: true })
      .click();
    assert.equal(
      await page.locator("#admin-sidebar").getAttribute("class"),
      "sider active",
    );
    await page
      .locator(".sider-overlay.active")
      .click({ position: { x: 370, y: 400 } });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.goto("http://127.0.0.1:3000/admin/setting/branding");
    await page
      .getByLabel("Logo trang chủ", { exact: true })
      .setInputFiles({
        name: "brand.png",
        mimeType: "image/png",
        buffer: pixel,
      });
    await page.locator(".branding-preview img").waitFor();
    await page.goto("http://127.0.0.1:3000/admin/not-a-page");
    await page
      .getByRole("heading", {
        name: "Trang quản trị không tồn tại",
        exact: true,
      })
      .waitFor();
    await page.goto("http://127.0.0.1:3000/not-a-page");
    await page
      .getByRole("heading", { name: "Trang này không tồn tại", exact: true })
      .waitFor();
    await page.goto(`http://127.0.0.1:3000/category/${category.slug}`);
    await page
      .getByRole("heading", { name: category.name, exact: true, level: 1 })
      .waitFor();
    await page.goto(
      "http://127.0.0.1:3000/search?stockAdult=3&stockChildren=1&stockBaby=0",
    );
    assert.equal(
      await page.getByLabel("Người lớn", { exact: true }).inputValue(),
      "3",
    );
    await page.goto("http://127.0.0.1:3000/admin/dashboard");
    await page.getByRole("img", { name: /Biểu đồ doanh thu/ }).waitFor();
    console.log(
      "PASS: Tất cả màn quản trị, tạo tài khoản chờ kích hoạt, bộ lọc khách, ảnh tour, logo preview và trang 404.",
    );
    await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
    await page.waitForURL(/\/admin\/account\/login/);
    console.log(
      "PASS: Cookie qua Next proxy → đăng nhập → danh sách → sửa tour → đăng xuất.",
    );
    const viewerContext = await browser.newContext();
    const viewer = await viewerContext.newPage();
    await viewer.goto("http://127.0.0.1:3000/admin/account/login");
    await viewer
      .getByLabel("Email", { exact: true })
      .fill("viewer@example.com");
    await viewer.getByLabel("Mật khẩu", { exact: true }).fill("Password@123");
    await viewer.getByRole("button", { name: "Tiếp tục", exact: true }).click();
    await viewer.waitForURL(/\/admin\/order\/list/);
    await viewer.goto(
      `http://127.0.0.1:3000/admin/order/edit/${reviewOrder.id}`,
    );
    await viewer.getByText("VNP-TEST-001", { exact: true }).waitFor();
    assert.equal(
      await viewer
        .getByRole("button", { name: "Lưu thông tin", exact: true })
        .count(),
      0,
    );
    const forbidden = await viewer.request.patch(
      `http://127.0.0.1:3000/api/v1/admin/order/edit/${reviewOrder.id}`,
      { data: { status: "done" } },
    );
    assert.equal(forbidden.status(), 403);
    await viewer.goto("http://127.0.0.1:3000/admin/tour/list");
    await viewer
      .getByRole("heading", { name: "Bạn chưa có quyền truy cập", exact: true })
      .waitFor();
    await viewerContext.close();
    console.log(
      "PASS: Người chỉ xem thấy chi tiết đơn nhưng không thể sửa trên FE hoặc API; xóa tour chỉ trong database tạm.",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("http://127.0.0.1:3000/search");
    await page.getByRole("button", { name: "Bộ lọc", exact: true }).click();
    await page.getByRole("button", { name: "Tìm tour", exact: true }).waitFor();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflow, false);
    const authContext = await browser.newContext();
    const authPage = await authContext.newPage();
    authPage.on("pageerror", (error) =>
      errors.push(error.stack || String(error)),
    );
    await authPage.goto("http://127.0.0.1:3000/admin/account/register");
    await authPage
      .getByLabel("Họ tên", { exact: true })
      .fill("Khách đăng ký thử");
    await authPage
      .getByLabel("Email", { exact: true })
      .fill("register-ui@example.com");
    await authPage.getByLabel("Mật khẩu", { exact: true }).fill("Password@123");
    await authPage.getByRole("checkbox").check();
    await authPage
      .getByRole("button", { name: "Tiếp tục", exact: true })
      .click();
    await authPage
      .getByRole("heading", { name: "Tài khoản đã được khởi tạo", exact: true })
      .waitFor();
    assert.equal(
      (await Account.findOne({ email: "register-ui@example.com" }))?.status,
      "initial",
    );
    await authPage.goto("http://127.0.0.1:3000/admin/account/forgot-password");
    await authPage
      .getByLabel("Email", { exact: true })
      .fill("viewer@example.com");
    await authPage
      .getByRole("button", { name: "Tiếp tục", exact: true })
      .click();
    await authPage.waitForURL(/account\/otp-password\?email=/);
    assert.match(latestOtp, /^[0-9]{6}$/);
    await authPage.getByLabel("Mã OTP", { exact: true }).fill(latestOtp);
    await authPage
      .getByRole("button", { name: "Tiếp tục", exact: true })
      .click();
    await authPage.waitForURL(/account\/reset-password/);
    await authPage
      .getByLabel("Mật khẩu mới", { exact: true })
      .fill("Changed@123");
    await authPage
      .getByLabel("Xác nhận mật khẩu", { exact: true })
      .fill("Different@123");
    await authPage
      .getByRole("button", { name: "Tiếp tục", exact: true })
      .click();
    await authPage
      .getByRole("alert")
      .filter({ hasText: "Mật khẩu xác nhận chưa khớp." })
      .waitFor();
    await authPage
      .getByLabel("Xác nhận mật khẩu", { exact: true })
      .fill("Changed@123");
    await authPage
      .getByRole("button", { name: "Tiếp tục", exact: true })
      .click();
    await authPage.waitForURL(/account\/login/);
    await authPage
      .getByLabel("Email", { exact: true })
      .fill("viewer@example.com");
    await authPage.getByLabel("Mật khẩu", { exact: true }).fill("Changed@123");
    await authPage
      .getByRole("button", { name: "Tiếp tục", exact: true })
      .click();
    await authPage.waitForURL(/admin\/order\/list/);
    await authPage.goto("http://127.0.0.1:3000/admin/profile/change-password");
    await authPage
      .getByLabel("Mật khẩu mới", { exact: true })
      .fill("Updated@123");
    await authPage
      .getByLabel("Nhập lại mật khẩu mới", { exact: true })
      .fill("Updated@123");
    await authPage
      .getByRole("button", { name: "Lưu thông tin", exact: true })
      .click();
    await authPage.waitForURL(/account\/login\?changed=1/);
    assert.equal(
      await bcrypt.compare(
        "Updated@123",
        (await Account.findOne({ email: "viewer@example.com" })).password,
      ),
      true,
    );
    await authContext.close();
    console.log(
      "PASS: Đăng ký, OTP bằng mail giả lập, xác nhận mật khẩu và đổi mật khẩu bắt đăng nhập lại.",
    );
    const Article = require("../models/article.model");
    const reviewArticle = await Article.create({
      title: "Tin thử bình luận",
      slug: "tin-thu-binh-luan",
      summary: "Tóm tắt",
      image: "/assets/images/blog-1.jpg",
      content: "<p>Nội dung bài</p>",
      status: "active",
    });
    const currentTour = await Tour.findById(tour.id);
    const reviewContext = await browser.newContext();
    const reviewPage = await reviewContext.newPage();
    await reviewPage.goto(`http://127.0.0.1:3000/tour/${currentTour.slug}`);
    const reviewSection = reviewPage.locator(".customer-reviews");
    await reviewSection.getByLabel("Tên hiển thị").fill("Khách kiểm thử");
    await reviewSection
      .getByLabel("Nội dung", { exact: true })
      .fill("Tour rất thú vị");
    await reviewSection.getByRole("button", { name: "Gửi nhận xét" }).click();
    await reviewSection.getByText("Tour rất thú vị", { exact: true }).waitFor();
    await reviewSection
      .getByRole("button", { name: "Sửa", exact: true })
      .click();
    await reviewSection
      .getByLabel("Nội dung", { exact: true })
      .fill("Tour rất đáng đi");
    await reviewSection.getByRole("button", { name: "Lưu thay đổi" }).click();
    await reviewSection
      .getByText("Tour rất đáng đi", { exact: true })
      .waitFor();
    await reviewPage.goto(`http://127.0.0.1:3000/blog/${reviewArticle.slug}`);
    await reviewSection.getByLabel("Tên hiển thị").fill("Khách kiểm thử");
    await reviewSection
      .getByLabel("Nội dung", { exact: true })
      .fill("Bài viết hữu ích");
    await reviewSection.getByRole("button", { name: "Gửi nhận xét" }).click();
    await reviewSection
      .getByText("Bài viết hữu ích", { exact: true })
      .waitFor();
    await reviewPage.goto("http://127.0.0.1:3000/admin/account/login");
    await reviewPage
      .getByLabel("Email", { exact: true })
      .fill("browser@example.com");
    await reviewPage
      .getByLabel("Mật khẩu", { exact: true })
      .fill("Password@123");
    await reviewPage
      .getByRole("button", { name: "Tiếp tục", exact: true })
      .click();
    await reviewPage.waitForURL(
      (url) =>
        url.pathname.startsWith("/admin/") &&
        !url.pathname.includes("/account/login"),
    );
    await reviewPage.goto("http://127.0.0.1:3000/admin/review/list");
    try {
      await reviewPage.getByText("Bài viết hữu ích", { exact: true }).waitFor();
    } catch (error) {
      console.error(
        "Trang phản hồi quản trị:",
        reviewPage.url(),
        await reviewPage.locator("body").innerText(),
      );
      throw error;
    }
    await reviewPage.getByLabel("Loại phản hồi").selectOption("tour");
    await reviewPage.getByLabel("Danh mục tour").selectOption(category.id);
    await reviewPage.getByRole("button", { name: "Lọc phản hồi" }).click();
    await reviewPage.getByText("Tour rất đáng đi", { exact: true }).waitFor();
    assert.equal(
      await reviewPage
        .locator(".review-admin")
        .getByRole("button", { name: "Sửa", exact: true })
        .count(),
      0,
    );
    await reviewPage.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await reviewPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      false,
    );
    await reviewPage.goto(`http://127.0.0.1:3000/tour/${currentTour.slug}`);
    await reviewSection
      .getByRole("heading", { name: "Đánh giá của khách hàng" })
      .waitFor();
    assert.equal(
      await reviewPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      false,
    );
    await reviewSection
      .getByRole("button", { name: "Xóa", exact: true })
      .click({ trial: true });
    reviewPage.once("dialog", (dialog) => dialog.accept());
    await reviewSection
      .getByRole("button", { name: "Xóa", exact: true })
      .click();
    await reviewSection
      .getByText("Chưa có nhận xét.", { exact: false })
      .waitFor();
    await reviewContext.close();
    console.log(
      "PASS: Khách gửi, sửa, xóa đánh giá và bình luận; quản trị lọc và chỉ đọc.",
    );
    const Banner = require("../models/banner.model");
    await Banner.create([
      {
        title: "Quảng cáo trái",
        placement: "news-left",
        source: "upload",
        image: "/assets/images/blog-1.jpg",
        target: "article",
        targetId: reviewArticle.id,
        status: "active",
        position: 1,
      },
      {
        title: "Quảng cáo phải",
        placement: "news-right",
        source: "upload",
        image: "/assets/images/blog-2.jpg",
        target: "article",
        targetId: reviewArticle.id,
        status: "active",
        position: 2,
      },
    ]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("http://127.0.0.1:3000/blog");
    await page
      .locator(".news-ad-left")
      .getByRole("link", { name: "Quảng cáo trái" })
      .waitFor();
    await page
      .locator(".news-ad-right")
      .getByRole("link", { name: "Quảng cáo phải" })
      .waitFor();
    await page
      .locator(".news-ad-right")
      .getByRole("link", { name: "Quảng cáo phải" })
      .click();
    await page.waitForURL(`**/blog/${reviewArticle.slug}`);
    await page.locator(".news-ad-left").waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      false,
    );
    console.log(
      "PASS: Banner hai bên trang tin và bài viết có liên kết, không tràn trên mobile.",
    );
    const phoneTour = await Tour.create({
      name: "Tour kiểm thử tổng đài",
      category: category.id,
      status: "active",
      locations: [city.id],
      departureDate: new Date(Date.now() + 86400000 * 10),
      priceNewAdult: 1000000,
      priceNewChildren: 500000,
      priceNewBaby: 0,
      stockAdult: 5,
      stockChildren: 2,
      stockBaby: 2,
    });
    const phoneContext = await browser.newContext();
    await phoneContext.request.post(
      "http://127.0.0.1:3000/api/v1/admin/account/login",
      {
        data: {
          email: "browser@example.com",
          password: "Password@123",
          rememberPassword: false,
        },
      },
    );
    const phonePage = await phoneContext.newPage();
    await phonePage.goto("http://127.0.0.1:3000/admin/phone-order/create");
    await phonePage
      .getByLabel("Họ tên", { exact: true })
      .fill("Khách tổng đài");
    await phonePage
      .getByLabel("Số điện thoại", { exact: true })
      .fill("0901234567");
    await phonePage
      .locator(".phone-order-line select")
      .nth(0)
      .selectOption(phoneTour.id);
    await phonePage
      .locator(".phone-order-line select")
      .nth(1)
      .selectOption(city.id);
    await phonePage.getByRole("button", { name: "Xác nhận đặt tour" }).click();
    try {
      await phonePage
        .getByRole("status")
        .filter({ hasText: "Đã tạo đơn" })
        .waitFor({ timeout: 10000 });
    } catch (error) {
      console.error(
        "Trang tổng đài:",
        await phonePage.locator("body").innerText(),
      );
      throw error;
    }
    await phonePage.getByRole("link", { name: "Xem và cập nhật đơn" }).click();
    await phonePage.getByRole("heading", { name: /Thông tin đơn/ }).waitFor();
    await phonePage
      .getByRole("button", { name: "Sao chép liên kết" })
      .waitFor();
    const operationsTour = await Tour.create({
      name: "Tour kiểm thử vận hành",
      category: category.id,
      status: "active",
      locations: [city.id],
      departureDate: new Date(Date.now() + 86400000 * 15),
      priceNewAdult: 900000,
      priceNewChildren: 0,
      priceNewBaby: 0,
      stockAdult: 5,
      stockChildren: 0,
      stockBaby: 0,
    });
    await phonePage.goto("http://127.0.0.1:3000/admin/departure/list");
    await phonePage
      .getByRole("heading", { name: "Thêm lịch khởi hành" })
      .waitFor();
    await phonePage
      .getByLabel("Tour", { exact: true })
      .selectOption(operationsTour.id);
    await phonePage
      .getByLabel("Ngày khởi hành", { exact: true })
      .fill(new Date(Date.now() + 86400000 * 20).toISOString().slice(0, 10));
    await phonePage
      .getByLabel("Giá người lớn", { exact: true })
      .fill("1200000");
    await phonePage.getByLabel("Chỗ người lớn còn", { exact: true }).fill("3");
    await phonePage.getByRole("button", { name: "Lưu lịch" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu lịch" })
      .waitFor();
    await phonePage.goto("http://127.0.0.1:3000/admin/operations/list");
    await phonePage
      .getByRole("heading", { name: "Hồ sơ và lịch gọi lại" })
      .waitFor();
    await phonePage
      .getByLabel("Điện thoại", { exact: true })
      .fill("0907654321");
    await phonePage.getByLabel("Tên", { exact: true }).fill("Khách CRM");
    await phonePage.getByRole("button", { name: "Lưu hồ sơ" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu thay đổi" })
      .waitFor();
    await phonePage.getByLabel("Chọn khách").selectOption("0907654321");
    await phonePage.getByLabel("Ghi chú").fill("Gọi tư vấn");
    await phonePage.getByRole("button", { name: "Lưu hồ sơ" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu thay đổi" })
      .waitFor();
    await phonePage.goto("http://127.0.0.1:3000/tour/" + operationsTour.slug);
    await phonePage.getByLabel("Lịch khởi hành").waitFor();
    await phonePage.getByRole("button", { name: "♡ Yêu thích" }).click();
    await phonePage
      .getByRole("button", { name: "So sánh", exact: true })
      .click();
    await phonePage.goto("http://127.0.0.1:3000/saved");
    await phonePage
      .getByText("Tour kiểm thử vận hành", { exact: true })
      .waitFor();
    await phonePage.goto("http://127.0.0.1:3000/compare");
    await phonePage
      .getByText("Tour kiểm thử vận hành", { exact: true })
      .waitFor();
    console.log("PASS: Tạo lịch, sửa CRM, chọn lịch, lưu và so sánh tour.");
    await phonePage.goto("http://127.0.0.1:3000/admin/business/list");
    await phonePage
      .getByLabel("Tên đối tác", { exact: true })
      .fill("Khách sạn kiểm thử");
    await phonePage.getByRole("button", { name: "Lưu đối tác" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu dữ liệu" })
      .waitFor();
    await phonePage
      .getByRole("button", { name: "Sửa", exact: true })
      .first()
      .click();
    await phonePage
      .getByLabel("Tên đối tác", { exact: true })
      .fill("Khách sạn cập nhật");
    await phonePage.getByRole("button", { name: "Lưu đối tác" }).click();
    await phonePage.getByText("Khách sạn cập nhật", { exact: true }).waitFor();
    await phonePage.getByRole("button", { name: "Chi phí tour" }).click();
    await phonePage
      .getByLabel("Tour", { exact: true })
      .selectOption(operationsTour.id);
    await phonePage.getByLabel("Khoản chi").fill("Chi phí xe");
    await phonePage.getByLabel("Chi phí thực tế").fill("250000");
    await phonePage.getByRole("button", { name: "Lưu chi phí" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu dữ liệu" })
      .waitFor();
    await phonePage.getByRole("button", { name: "Báo cáo lợi nhuận" }).click();
    await phonePage
      .getByRole("heading", { name: "Báo cáo kinh doanh" })
      .waitFor();
    process.env.GMAIL_USER = "test@example.com";
    process.env.GMAIL_PASS = "test";
    await phonePage.goto("http://127.0.0.1:3000/account");
    await phonePage
      .getByRole("button", { name: "Tạo tài khoản", exact: true })
      .click();
    await phonePage
      .getByLabel("Họ tên", { exact: true })
      .fill("Khách kiểm thử");
    await phonePage
      .getByLabel("Email", { exact: true })
      .fill("customer-browser@example.com");
    await phonePage.getByRole("button", { name: "Gửi mã OTP đăng ký" }).click();
    await phonePage.getByLabel("Mã xác minh").waitFor();
    await phonePage.getByLabel("Mã xác minh").fill(latestOtp);
    await phonePage
      .getByRole("button", { name: "Xác nhận và tạo tài khoản", exact: true })
      .click();
    await phonePage
      .getByRole("heading", { name: "Tổng quan", exact: true })
      .waitFor();
    await phonePage.goto("http://127.0.0.1:3000/account/profile");
    await phonePage
      .getByLabel("Họ tên", { exact: true })
      .fill("Khách kiểm thử");
    await phonePage.getByRole("button", { name: "Lưu thay đổi" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu thông tin cá nhân" })
      .waitFor();
    await phonePage.goto("http://127.0.0.1:3000/account/requests");
    await phonePage
      .getByRole("heading", { name: "Yêu cầu và báo giá" })
      .waitFor();
    const quoteForm = phonePage
      .locator("section")
      .filter({
        has: phonePage.getByRole("heading", { name: "Yêu cầu và báo giá" }),
      })
      .locator("form");
    await quoteForm
      .getByLabel("Nội dung", { exact: true })
      .fill("Tôi muốn đặt tour riêng cho gia đình");
    await phonePage.getByRole("button", { name: "Gửi yêu cầu" }).click();
    await phonePage.getByText("Đã gửi yêu cầu.", { exact: true }).waitFor();
    await phonePage
      .getByText("Tôi muốn đặt tour riêng cho gia đình", { exact: true })
      .waitFor();
    await phonePage.goto("http://127.0.0.1:3000/account/tickets");
    await phonePage.getByRole("heading", { name: "Vé điện tử" }).waitFor();
    await phonePage.goto("http://127.0.0.1:3000/account/notifications");
    await phonePage.getByRole("heading", { name: "Thông báo" }).waitFor();
    console.log("PASS: Khách gửi yêu cầu báo giá, xem vé và thông báo.");
    await phonePage.getByRole("button", { name: "Đăng xuất" }).click();
    await phonePage
      .getByRole("button", { name: "Gửi mã OTP đăng nhập" })
      .waitFor();
    await phonePage
      .getByRole("button", { name: "Đăng nhập", exact: true })
      .click();
    await phonePage
      .getByLabel("Email", { exact: true })
      .fill("customer-browser@example.com");
    await phonePage
      .getByRole("button", { name: "Gửi mã OTP đăng nhập" })
      .click();
    await phonePage.getByLabel("Mã xác minh").waitFor();
    await phonePage.getByLabel("Mã xác minh").fill(latestOtp);
    await phonePage
      .getByRole("button", { name: "Xác nhận đăng nhập", exact: true })
      .click();
    await phonePage
      .getByRole("heading", { name: "Tổng quan", exact: true })
      .waitFor();
    console.log(
      "PASS: Đăng ký, OTP bằng mail giả lập, xác nhận mật khẩu và đổi mật khẩu bắt đăng nhập lại.",
    );
    const Article = require("../models/article.model");
    const reviewArticle = await Article.create({
      title: "Tin thử bình luận",
      slug: "tin-thu-binh-luan",
      summary: "Tóm tắt",
      image: "/assets/images/blog-1.jpg",
      content: "<p>Nội dung bài</p>",
      status: "active",
    });
    const currentTour = await Tour.findById(tour.id);
    const reviewContext = await browser.newContext();
    const reviewPage = await reviewContext.newPage();
    await reviewPage.goto(`http://127.0.0.1:3000/tour/${currentTour.slug}`);
    const reviewSection = reviewPage.locator(".customer-reviews");
    await reviewSection.getByLabel("Tên hiển thị").fill("Khách kiểm thử");
    await reviewSection
      .getByLabel("Nội dung", { exact: true })
      .fill("Tour rất thú vị");
    await reviewSection.getByRole("button", { name: "Gửi nhận xét" }).click();
    await reviewSection.getByText("Tour rất thú vị", { exact: true }).waitFor();
    await reviewSection
      .getByRole("button", { name: "Sửa", exact: true })
      .click();
    await reviewSection
      .getByLabel("Nội dung", { exact: true })
      .fill("Tour rất đáng đi");
    await reviewSection.getByRole("button", { name: "Lưu thay đổi" }).click();
    await reviewSection
      .getByText("Tour rất đáng đi", { exact: true })
      .waitFor();
    await reviewPage.goto(`http://127.0.0.1:3000/blog/${reviewArticle.slug}`);
    await reviewSection.getByLabel("Tên hiển thị").fill("Khách kiểm thử");
    await reviewSection
      .getByLabel("Nội dung", { exact: true })
      .fill("Bài viết hữu ích");
    await reviewSection.getByRole("button", { name: "Gửi nhận xét" }).click();
    await reviewSection
      .getByText("Bài viết hữu ích", { exact: true })
      .waitFor();
    await reviewPage.goto("http://127.0.0.1:3000/admin/account/login");
    await reviewPage
      .getByLabel("Email", { exact: true })
      .fill("browser@example.com");
    await reviewPage
      .getByLabel("Mật khẩu", { exact: true })
      .fill("Password@123");
    await reviewPage
      .getByRole("button", { name: "Tiếp tục", exact: true })
      .click();
    await reviewPage.waitForURL(
      (url) =>
        url.pathname.startsWith("/admin/") &&
        !url.pathname.includes("/account/login"),
    );
    await reviewPage.goto("http://127.0.0.1:3000/admin/review/list");
    try {
      await reviewPage.getByText("Bài viết hữu ích", { exact: true }).waitFor();
    } catch (error) {
      console.error(
        "Trang phản hồi quản trị:",
        reviewPage.url(),
        await reviewPage.locator("body").innerText(),
      );
      throw error;
    }
    await reviewPage.getByLabel("Loại phản hồi").selectOption("tour");
    await reviewPage.getByLabel("Danh mục tour").selectOption(category.id);
    await reviewPage.getByRole("button", { name: "Lọc phản hồi" }).click();
    await reviewPage.getByText("Tour rất đáng đi", { exact: true }).waitFor();
    assert.equal(
      await reviewPage
        .locator(".review-admin")
        .getByRole("button", { name: "Sửa", exact: true })
        .count(),
      0,
    );
    await reviewPage.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await reviewPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      false,
    );
    await reviewPage.goto(`http://127.0.0.1:3000/tour/${currentTour.slug}`);
    await reviewSection
      .getByRole("heading", { name: "Đánh giá của khách hàng" })
      .waitFor();
    assert.equal(
      await reviewPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      false,
    );
    await reviewSection
      .getByRole("button", { name: "Xóa", exact: true })
      .click({ trial: true });
    reviewPage.once("dialog", (dialog) => dialog.accept());
    await reviewSection
      .getByRole("button", { name: "Xóa", exact: true })
      .click();
    await reviewSection
      .getByText("Chưa có nhận xét.", { exact: false })
      .waitFor();
    await reviewContext.close();
    console.log(
      "PASS: Khách gửi, sửa, xóa đánh giá và bình luận; quản trị lọc và chỉ đọc.",
    );
    const Banner = require("../models/banner.model");
    await Banner.create([
      {
        title: "Quảng cáo trái",
        placement: "news-left",
        source: "upload",
        image: "/assets/images/blog-1.jpg",
        target: "article",
        targetId: reviewArticle.id,
        status: "active",
        position: 1,
      },
      {
        title: "Quảng cáo phải",
        placement: "news-right",
        source: "upload",
        image: "/assets/images/blog-2.jpg",
        target: "article",
        targetId: reviewArticle.id,
        status: "active",
        position: 2,
      },
    ]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("http://127.0.0.1:3000/blog");
    await page
      .locator(".news-ad-left")
      .getByRole("link", { name: "Quảng cáo trái" })
      .waitFor();
    await page
      .locator(".news-ad-right")
      .getByRole("link", { name: "Quảng cáo phải" })
      .waitFor();
    await page
      .locator(".news-ad-right")
      .getByRole("link", { name: "Quảng cáo phải" })
      .click();
    await page.waitForURL(`**/blog/${reviewArticle.slug}`);
    await page.locator(".news-ad-left").waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      false,
    );
    console.log(
      "PASS: Banner hai bên trang tin và bài viết có liên kết, không tràn trên mobile.",
    );
    const phoneTour = await Tour.create({
      name: "Tour kiểm thử tổng đài",
      category: category.id,
      status: "active",
      locations: [city.id],
      departureDate: new Date(Date.now() + 86400000 * 10),
      priceNewAdult: 1000000,
      priceNewChildren: 500000,
      priceNewBaby: 0,
      stockAdult: 5,
      stockChildren: 2,
      stockBaby: 2,
    });
    const phoneContext = await browser.newContext();
    await phoneContext.request.post(
      "http://127.0.0.1:3000/api/v1/admin/account/login",
      {
        data: {
          email: "browser@example.com",
          password: "Password@123",
          rememberPassword: false,
        },
      },
    );
    const phonePage = await phoneContext.newPage();
    await phonePage.goto("http://127.0.0.1:3000/admin/phone-order/create");
    await phonePage
      .getByLabel("Họ tên", { exact: true })
      .fill("Khách tổng đài");
    await phonePage
      .getByLabel("Số điện thoại", { exact: true })
      .fill("0901234567");
    await phonePage
      .locator(".phone-order-line select")
      .nth(0)
      .selectOption(phoneTour.id);
    await phonePage
      .locator(".phone-order-line select")
      .nth(1)
      .selectOption(city.id);
    await phonePage.getByRole("button", { name: "Xác nhận đặt tour" }).click();
    try {
      await phonePage
        .getByRole("status")
        .filter({ hasText: "Đã tạo đơn" })
        .waitFor({ timeout: 10000 });
    } catch (error) {
      console.error(
        "Trang tổng đài:",
        await phonePage.locator("body").innerText(),
      );
      throw error;
    }
    await phonePage.getByRole("link", { name: "Xem và cập nhật đơn" }).click();
    await phonePage.getByRole("heading", { name: /Thông tin đơn/ }).waitFor();
    await phonePage
      .getByRole("button", { name: "Sao chép liên kết" })
      .waitFor();
    const operationsTour = await Tour.create({
      name: "Tour kiểm thử vận hành",
      category: category.id,
      status: "active",
      locations: [city.id],
      departureDate: new Date(Date.now() + 86400000 * 15),
      priceNewAdult: 900000,
      priceNewChildren: 0,
      priceNewBaby: 0,
      stockAdult: 5,
      stockChildren: 0,
      stockBaby: 0,
    });
    await phonePage.goto("http://127.0.0.1:3000/admin/departure/list");
    await phonePage
      .getByRole("heading", { name: "Thêm lịch khởi hành" })
      .waitFor();
    await phonePage
      .getByLabel("Tour", { exact: true })
      .selectOption(operationsTour.id);
    await phonePage
      .getByLabel("Ngày khởi hành", { exact: true })
      .fill(new Date(Date.now() + 86400000 * 20).toISOString().slice(0, 10));
    await phonePage
      .getByLabel("Giá người lớn", { exact: true })
      .fill("1200000");
    await phonePage.getByLabel("Chỗ người lớn còn", { exact: true }).fill("3");
    await phonePage.getByRole("button", { name: "Lưu lịch" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu lịch" })
      .waitFor();
    await phonePage.goto("http://127.0.0.1:3000/admin/operations/list");
    await phonePage
      .getByRole("heading", { name: "Hồ sơ và lịch gọi lại" })
      .waitFor();
    await phonePage
      .getByLabel("Điện thoại", { exact: true })
      .fill("0907654321");
    await phonePage.getByLabel("Tên", { exact: true }).fill("Khách CRM");
    await phonePage.getByRole("button", { name: "Lưu hồ sơ" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu thay đổi" })
      .waitFor();
    await phonePage.getByLabel("Chọn khách").selectOption("0907654321");
    await phonePage.getByLabel("Ghi chú").fill("Gọi tư vấn");
    await phonePage.getByRole("button", { name: "Lưu hồ sơ" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu thay đổi" })
      .waitFor();
    await phonePage.goto("http://127.0.0.1:3000/tour/" + operationsTour.slug);
    await phonePage.getByLabel("Lịch khởi hành").waitFor();
    await phonePage.getByRole("button", { name: "♡ Yêu thích" }).click();
    await phonePage
      .getByRole("button", { name: "So sánh", exact: true })
      .click();
    await phonePage.goto("http://127.0.0.1:3000/saved");
    await phonePage
      .getByText("Tour kiểm thử vận hành", { exact: true })
      .waitFor();
    await phonePage.goto("http://127.0.0.1:3000/compare");
    await phonePage
      .getByText("Tour kiểm thử vận hành", { exact: true })
      .waitFor();
    console.log("PASS: Tạo lịch, sửa CRM, chọn lịch, lưu và so sánh tour.");
    await phonePage.goto("http://127.0.0.1:3000/admin/business/list");
    await phonePage
      .getByLabel("Tên đối tác", { exact: true })
      .fill("Khách sạn kiểm thử");
    await phonePage.getByRole("button", { name: "Lưu đối tác" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu dữ liệu" })
      .waitFor();
    await phonePage
      .getByRole("button", { name: "Sửa", exact: true })
      .first()
      .click();
    await phonePage
      .getByLabel("Tên đối tác", { exact: true })
      .fill("Khách sạn cập nhật");
    await phonePage.getByRole("button", { name: "Lưu đối tác" }).click();
    await phonePage.getByText("Khách sạn cập nhật", { exact: true }).waitFor();
    await phonePage.getByRole("button", { name: "Chi phí tour" }).click();
    await phonePage
      .getByLabel("Tour", { exact: true })
      .selectOption(operationsTour.id);
    await phonePage.getByLabel("Khoản chi").fill("Chi phí xe");
    await phonePage.getByLabel("Chi phí thực tế").fill("250000");
    await phonePage.getByRole("button", { name: "Lưu chi phí" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu dữ liệu" })
      .waitFor();
    await phonePage.getByRole("button", { name: "Báo cáo lợi nhuận" }).click();
    await phonePage
      .getByRole("heading", { name: "Báo cáo kinh doanh" })
      .waitFor();
    process.env.GMAIL_USER = "test@example.com";
    process.env.GMAIL_PASS = "test";
    await phonePage.goto("http://127.0.0.1:3000/account");
    await phonePage
      .getByRole("button", { name: "Tạo tài khoản", exact: true })
      .click();
    await phonePage
      .getByLabel("Họ tên", { exact: true })
      .fill("Khách kiểm thử");
    await phonePage
      .getByLabel("Email", { exact: true })
      .fill("customer-browser@example.com");
    await phonePage.getByRole("button", { name: "Gửi mã OTP đăng ký" }).click();
    await phonePage.getByLabel("Mã xác minh").waitFor();
    await phonePage.getByLabel("Mã xác minh").fill(latestOtp);
    await phonePage
      .getByRole("button", { name: "Xác nhận và tạo tài khoản", exact: true })
      .click();
    await phonePage
      .getByRole("heading", { name: "Lịch sử đặt tour" })
      .waitFor();
    await phonePage
      .getByLabel("Họ tên", { exact: true })
      .fill("Khách kiểm thử");
    await phonePage.getByRole("button", { name: "Lưu hồ sơ" }).click();
    await phonePage
      .getByRole("status")
      .filter({ hasText: "Đã lưu hồ sơ" })
      .waitFor();
    await phonePage
      .getByRole("heading", { name: "Yêu cầu và báo giá" })
      .waitFor();
    const quoteForm = phonePage
      .locator("section")
      .filter({
        has: phonePage.getByRole("heading", { name: "Yêu cầu và báo giá" }),
      })
      .locator("form");
    await quoteForm
      .getByLabel("Nội dung", { exact: true })
      .first()
      .fill("Tôi muốn đặt tour riêng cho gia đình");
    await phonePage.getByRole("button", { name: "Gửi yêu cầu" }).click();
    await phonePage.getByText("Đã gửi yêu cầu.", { exact: true }).waitFor();
    await phonePage
      .getByText("Tôi muốn đặt tour riêng cho gia đình", { exact: true })
      .waitFor();
    await phonePage.getByRole("heading", { name: "Vé điện tử" }).waitFor();
    await phonePage.getByRole("heading", { name: "Thông báo" }).waitFor();
    console.log("PASS: Khách gửi yêu cầu báo giá, xem vé và thông báo.");
    await phonePage.getByRole("button", { name: "Đăng xuất" }).click();
    await phonePage.getByRole("button", { name: "Gửi mã đăng nhập" }).waitFor();
    await phonePage.getByRole("link", { name: "Đăng ký", exact: true }).click();
    await phonePage
      .getByRole("heading", { name: "Đăng ký tài khoản" })
      .waitFor();
    await phonePage.getByLabel("Họ tên", { exact: true }).waitFor();
    await phonePage
      .getByRole("button", { name: "Gửi mã OTP đăng ký" })
      .waitFor();
    console.log(
      "PASS: Tài khoản khách, sửa đối tác, chi phí và báo cáo tài chính.",
    );
    await phoneContext.close();
    console.log("PASS: Tổng đài tạo đơn, mở chi tiết và liên kết thanh toán.");
    const linksContext = await browser.newContext();
    const linksLogin = await linksContext.request.post(
      "http://127.0.0.1:3000/api/v1/admin/account/login",
      {
        data: {
          email: "browser@example.com",
          password: "Password@123",
          rememberPassword: false,
        },
      },
    );
    assert.equal(linksLogin.status(), 200);
    const linksAdmin = await linksContext.newPage();
    await linksAdmin.goto("http://127.0.0.1:3000/admin/setting/contact-links");
    await linksAdmin
      .getByLabel("Facebook hoặc Messenger")
      .fill("https://m.me/travel-demo");
    await linksAdmin
      .getByLabel("Zalo", { exact: true })
      .fill("https://zalo.me/0901234567");
    await linksAdmin.getByLabel("Số điện thoại tư vấn").fill("0901234567");
    await linksAdmin.getByRole("button", { name: "Lưu liên kết" }).click();
    await linksAdmin
      .getByRole("status")
      .filter({ hasText: "Đã lưu liên kết" })
      .waitFor();
    const linksClient = await linksContext.newPage();
    await linksClient.goto("http://127.0.0.1:3000/");
    const facebook = linksClient.getByRole("link", {
      name: "Liên hệ Facebook",
    });
    const zalo = linksClient.getByRole("link", { name: "Liên hệ Zalo" });
    const phone = linksClient.getByRole("link", {
      name: /Gọi tư vấn 0901234567/,
    });
    await facebook.waitFor();
    assert.equal(
      await facebook.getAttribute("href"),
      "https://m.me/travel-demo",
    );
    assert.equal(await zalo.getAttribute("href"), "https://zalo.me/0901234567");
    assert.equal(await phone.getAttribute("href"), "tel:0901234567");
    assert.equal(await facebook.locator("svg").count(), 1);
    assert.equal(await zalo.locator("svg").count(), 1);
    assert.equal(await phone.locator("svg").count(), 1);
    await linksClient.getByRole("button", { name: "Mở chat tư vấn" }).click();
    await linksClient.getByRole("button", { name: "Đóng chat" }).click();
    await linksClient.setViewportSize({ width: 375, height: 760 });
    assert.equal(await phone.isVisible(), true);
    await linksContext.close();
    console.log(
      "PASS: Admin lưu Facebook, Zalo, điện thoại; SVG và liên kết hiển thị trên desktop/mobile.",
    );
    const callback = await page.request.get(
      "http://127.0.0.1:3000/api/v1/order/payment-vnpay-result",
      { maxRedirects: 0 },
    );
    assert.equal(callback.status(), 303);
    await new Promise<void>((resolve) => chatIo!.close(() => resolve()));
    chatIo = undefined;
    server = undefined;
    const unavailable = await page.request.get(
      "http://127.0.0.1:3000/api/v1/admin/dashboard",
    );
    assert.equal(unavailable.status(), 502);
    assert.match(
      (await unavailable.json()).message,
      /Không kết nối được backend/,
    );
    assert.deepEqual(
      hydrationWarnings,
      [],
      "Không được có cảnh báo hydration trong trình duyệt sạch",
    );
    console.log(
      `PASS: Không có cảnh báo hydration trong trình duyệt sạch (${process.env.FRONTEND_TEST_MODE || "development"}).`,
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: Trang tìm kiếm mobile không tràn ngang, không có lỗi JavaScript.",
    );
  } catch (error) {
    console.error("Frontend test failed:", error, "Page errors:", errors);
    if (browser) {
      const activePage = browser.contexts()[0]?.pages()[0];
      await activePage?.screenshot({
        path: "/tmp/tiny-error.png",
        fullPage: true,
      });
      console.error(
        "Trang kiểm thử:",
        activePage?.url(),
        await activePage?.locator("main").innerText(),
      );
    }
    throw error;
  } finally {
    for (const context of browser?.contexts() || []) {
      await context.unrouteAll({ behavior: "ignoreErrors" });
    }
    await browser?.close();
    if (
      frontend &&
      frontend.exitCode === null &&
      frontend.signalCode === null
    ) {
      const exited = once(frontend, "exit");
      frontend.kill("SIGTERM");
      const timer = setTimeout(() => frontend?.kill("SIGKILL"), 10000);
      await exited;
      clearTimeout(timer);
    }
    if (chatIo) {
      await new Promise<void>((resolve) => chatIo!.close(() => resolve()));
      server = undefined;
    }
    if (server) {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    if (legacyServer) {
      legacyServer.closeAllConnections();
      await new Promise<void>((resolve) =>
        legacyServer!.close(() => resolve()),
      );
    }
    await mongoose.disconnect();
    await mongo?.stop();
    await rm(dbPath, { recursive: true, force: true });
  }
};
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
