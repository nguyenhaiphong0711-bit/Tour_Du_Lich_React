import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { publicData } from "./helpers/response";

const clientRoutes = require("../routes/client/index.route");
const adminRoutes = require("../routes/admin/index.route");
const auth = require("../middlewares/admin/auth.middleware");
const variables = require("../config/variable.config");

export const createApp = () => {
  const app = express();
  const origins = (process.env.CORS_ORIGINS || "http://localhost:3000")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
  app.disable("x-powered-by");
  if(process.env.TRUST_PROXY) {
    app.set("trust proxy", Number(process.env.TRUST_PROXY));
  }
  app.use(cors({ origin: origins, credentials: true }));
  app.use(express.json({ limit: "256kb" }));
  app.use(cookieParser());
  app.use((req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "no-store");
    const origin = req.get("origin");
    if(!["GET", "HEAD", "OPTIONS"].includes(req.method) && origin && !origins.includes(origin)) {
      res.status(403).json({ code: "error", message: "Nguồn yêu cầu không hợp lệ." });
      return;
    }
    next();
  });
  app.get("/health", (req, res) => {
    res.json({ status: "ok", service: "tour-api" });
  });
  app.locals.pathAdmin = variables.pathAdmin;
  (globalThis as typeof globalThis & { pathAdmin: string }).pathAdmin = variables.pathAdmin;

  // Cho phép chuyển từng controller sang API mà không đổi thuật toán nghiệp vụ.
  // Bản API không đăng ký view engine và không kết xuất Pug.
  app.use("/api/v1", (req, res, next) => {
    res.locals.api = true;
    const json = res.json.bind(res);
    const redirect = res.redirect.bind(res);
    res.json = ((body: unknown) => json(publicData(body))) as typeof res.json;
    res.render = ((view: string, data: Record<string, unknown> = {}) => {
      if(req.originalUrl.split("?")[0] === "/api/v1/order/payment-vnpay-result") {
        return res.redirect(303, new URL("/order/payment-error", process.env.FRONTEND_URL || "http://localhost:3000").href);
      }
      if(view.endsWith("error-404")) {
        res.status(404);
      }
      const { settings, _locals, cache, ...locals } = res.locals;
      return res.json({ code: res.statusCode >= 400 ? "error" : "success", page: view, data: { ...locals, ...data } });
    }) as typeof res.render;
    res.redirect = ((statusOrUrl: number | string, target?: string) => {
      const url = typeof statusOrUrl === "string" ? statusOrUrl : target || "/";
      if(req.originalUrl.split("?")[0] === "/api/v1/order/payment-vnpay-result") {
        return redirect(303, new URL(url, process.env.FRONTEND_URL || "http://localhost:3000").href);
      }
      return res.json({ code: "success", redirect: url });
    }) as typeof res.redirect;
    next();
  });
  app.get("/api/v1/admin/auth/me", auth.verifyToken, (req, res) => {
    res.json({ code: "success", data: { account: res.locals.account, permissions: res.locals.permissions } });
  });
  app.use("/api/v1/admin", adminRoutes);
  const setting = require("../middlewares/client/setting.middleware");
  const categories = require("../middlewares/client/category.middleware");
  const cities = require("../middlewares/client/city.middleware");
  app.get("/api/v1/site", setting.websiteInfo, categories.list, cities.list, (req, res) => {
    res.json({ code: "success", data: res.locals });
  });
  app.use("/api/v1", clientRoutes);
  app.use((req, res) => {
    res.status(404).json({ code: "error", message: "Không tìm thấy API." });
  });
  const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
    if(res.headersSent) {
      next(error);
      return;
    }
    const message = error.code === 11000 ? "Dữ liệu đã tồn tại." :
      error.code === "LIMIT_FILE_SIZE" ? "Ảnh không được vượt quá 5 MB." :
      "Không thể xử lý yêu cầu. Vui lòng kiểm tra dữ liệu hoặc thử lại sau.";
    console.error(error.name, error.code || "", error.message);
    res.status(error.type === "entity.parse.failed" ? 400 : 500).json({ code: "error", message });
  };
  app.use(errorHandler);
  return app;
};
