import express from "express";
import crypto from "node:crypto";
import { readEnvironment } from "./config/env";
import { checkMaintenance } from "./maintenance";

const wrapper = express();
let application: ReturnType<typeof express> | undefined;
let initializing: Promise<void> | undefined;

class StartupFailure extends Error {
  constructor(public reason: string) {
    super(reason);
  }
}

const databaseFailure = (error: unknown) => {
  const details = error as { name?: string; code?: number; message?: string };
  if(details.code === 18 || details.name === "MongoServerError" && /authentication/i.test(details.message || "")) {
    return new StartupFailure("DATABASE_AUTH");
  }
  return new StartupFailure("DATABASE_CONNECTION");
};

async function ready() {
  if(application) return;
  if(!initializing) {
    initializing = (async () => {
      try {
        readEnvironment();
      } catch {
        throw new StartupFailure("CONFIGURATION");
      }
      try {
        await require("../config/database.config").connect();
      } catch(error) {
        throw databaseFailure(error);
      }
      try {
        const { createApp } = await import("./app");
        application = createApp();
      } catch(error) {
        const details = error as { name?: string; code?: string; message?: string };
        let message = String(details.message || "Không có chi tiết").split("\n")[0];
        message = message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, "[redacted]");
        for(const [key, value] of Object.entries(process.env)) {
          if(value && value.length >= 8 && /SECRET|PASSWORD|PASS|TOKEN|API_KEY|DATABASE/i.test(key)) {
            message = message.split(value).join("[redacted]");
          }
        }
        console.error("Application initialization failed:", details.name, details.code, message);
        throw new StartupFailure("APPLICATION_INIT");
      }
    })().catch(error => {
      initializing = undefined;
      throw error;
    });
  }
  await initializing;
}

wrapper.get("/health", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await ready();
    res.json({ status: "ok", service: "tour-api" });
  } catch(error) {
    const reason = error instanceof StartupFailure ? error.reason : "APPLICATION_INIT";
    console.error("Backend startup:", reason);
    res.status(503).json({ status: "unavailable", reason });
  }
});

wrapper.use(async (req, res, next) => {
  try {
    await ready();
    next();
  } catch(error) {
    console.error("Backend startup:", error instanceof StartupFailure ? error.reason : "APPLICATION_INIT");
    res.status(503).json({ code: "error", message: "Dịch vụ tạm thời chưa sẵn sàng." });
  }
});

wrapper.get("/api/cron/maintenance", async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const received = Buffer.from(req.get("authorization") || "");
  const expected = Buffer.from("Bearer " + (secret || ""));
  if(!secret || received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
    res.status(401).end();
    return;
  }
  try {
    await checkMaintenance();
    res.json({ status: "ok" });
  } catch(error) {
    console.error("Lỗi tác vụ định kỳ:", error);
    res.status(500).json({ status: "error" });
  }
});

wrapper.use(async (req, res) => {
  try {
    await checkMaintenance();
  } catch(error) {
    console.error("Lỗi kiểm tra tác vụ:", error);
  }
  application!(req, res);
});
export default wrapper;
