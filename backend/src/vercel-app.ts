import express from "express";
import crypto from "node:crypto";
import { readEnvironment } from "./config/env";
import { checkMaintenance } from "./maintenance";

const wrapper = express();
let application: ReturnType<typeof express> | undefined;
let initializing: Promise<void> | undefined;

async function ready() {
  if(application) return;
  if(!initializing) {
    initializing = (async () => {
      readEnvironment();
      await require("../config/database.config").connect();
      const { createApp } = await import("./app");
      application = createApp();
    })().catch(error => {
      initializing = undefined;
      throw error;
    });
  }
  await initializing;
}

wrapper.use(async (req, res, next) => {
  try {
    await ready();
    next();
  } catch(error) {
    console.error("Không kết nối được backend:", error instanceof Error ? error.message : "Lỗi kết nối");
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
