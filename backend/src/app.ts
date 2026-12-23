import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { publicData } from "./helpers/response";
import { accountDto, contextDto } from "./helpers/dto";
import { getBrandingImage } from "../helpers/branding-image.helper";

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

  // Chuẩn hóa JSON tại biên API; controller chủ động trả data hoặc redirect.
  app.use("/api/v1", (req, res, next) => {
    res.locals.api = true;
    const json = res.json.bind(res);
    res.json = ((body: unknown) => json(publicData(body))) as typeof res.json;
    next();
  });
  app.get("/api/v1/admin/auth/me", auth.verifyToken, (req, res) => {
    res.json({ code: "success", data: { account: accountDto(res.locals.account), permissions: res.locals.permissions } });
  });
  app.use("/api/v1/admin", adminRoutes);
  app.get("/api/v1/branding/logo/:id", getBrandingImage);
  const setting = require("../middlewares/client/setting.middleware");
  const categories = require("../middlewares/client/category.middleware");
  const cities = require("../middlewares/client/city.middleware");
  app.get("/api/v1/site", setting.websiteInfo, categories.list, cities.list, (req, res) => {
    res.json({ code: "success", data: contextDto(res.locals) });
  });
  app.use("/api/v1/chat", require("../routes/client/chat.route"));
  app.use("/api/v1/reviews", require("../routes/client/review.route"));
  app.get("/api/v1/news-banners", async (req, res) => {
    const banners = await require("../helpers/banner.helper").newsBanners();
    res.json({ code: "success", data: { banners } });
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
