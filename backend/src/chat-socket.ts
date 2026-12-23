import { Server } from "socket.io";
import type { Server as HttpServer } from "node:http";
import type { Express } from "express";

const chat = require("../helpers/chat.helper");

export const attachChat = (server: HttpServer, app: Express) => {
  const origins = (process.env.CORS_ORIGINS || "http://localhost:3000")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
  const io = new Server(server, {
    cors: { origin: origins, credentials: true },
    allowRequest: (request, callback) => {
      const origin = request.headers.origin;
      callback(null, !origin || origins.includes(origin));
    }
  });
  app.set("chatIo", io);

  io.use(async (socket, next) => {
    try {
      if(socket.handshake.auth.visitorKey) {
        const conversation = await chat.findVisitor(socket.handshake.auth.visitorKey);
        if(!conversation) {
          return next(new Error("Phiên chat không hợp lệ."));
        }
        socket.data.room = "visitor:" + conversation.id;
      } else {
        const cookies = socket.handshake.headers.cookie || "";
        const token = cookies.split(";")
          .map(item => item.trim())
          .find(item => item.startsWith("token="))
          ?.slice(6);
        const account = await chat.staffFromToken(token ? decodeURIComponent(token) : "");
        if(!account) {
          return next(new Error("Không có quyền truy cập."));
        }
        socket.data.room = "staff";
        socket.data.staffToken = token ? decodeURIComponent(token) : "";
      }
      next();
    } catch {
      next(new Error("Không thể kết nối chat."));
    }
  });

  io.on("connection", socket => {
    void socket.join(socket.data.room as string);
    let checking = false;
    const timer = setInterval(async () => {
      if(checking || !socket.data.staffToken) {
        return;
      }
      checking = true;
      try {
        if(!await chat.staffFromToken(socket.data.staffToken)) {
          socket.disconnect(true);
        }
      } finally {
        checking = false;
      }
    }, 15000);
    timer.unref();
    socket.on("disconnect", () => clearInterval(timer));
  });
  return io;
};
