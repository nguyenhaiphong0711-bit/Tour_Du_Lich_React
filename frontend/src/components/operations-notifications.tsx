"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import Link from "next/link";
import { io } from "socket.io-client";

type Notice = { kind: "created" | "paid"; id: string; code: string };

export default function OperationsNotifications({
  enabled
}: {
  enabled: boolean;
}) {
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (!enabled) return;
    if (process.env.NEXT_PUBLIC_CHAT_POLLING === "true") {
      let since = new Date().toISOString();
      let active = true;
      let busy = false;
      const poll = async () => {
        if (busy) return;
        busy = true;
        const started = new Date().toISOString();
        try {
          const result = await api<{ notices: Notice[] }>(
            "/admin/operations/notices?since=" + encodeURIComponent(since)
          );
          if (active && result.data?.notices.length)
            setNotice(result.data.notices[0]);
          since = started;
        } catch {
          // Giữ mốc cũ để thử lại khi kết nối phục hồi.
        } finally {
          busy = false;
        }
      };
      const timer = setInterval(() => void poll(), 10000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }
    const url =
      process.env.NEXT_PUBLIC_CHAT_SOCKET_URL ||
      (window.location.port === "3000"
        ? window.location.protocol + "//" + window.location.hostname + ":5000"
        : window.location.origin);
    const socket = io(url, {
      withCredentials: true,
      auth: { channel: "operations" }
    });
    socket.on("operations:notification", (message: Notice) =>
      setNotice(message)
    );
    return () => {
      socket.disconnect();
    };
  }, [enabled]);
  if (!notice) return null;
  return (
    <aside
      className="operations-notice"
      role="status"
    >
      <Link
        href={`/admin/order/edit/${notice.id}`}
        onClick={() => setNotice(null)}
      >
        {notice.kind === "paid" ? "Đã thanh toán" : "Đơn mới"} · {notice.code}
      </Link>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={() => setNotice(null)}
      >
        ×
      </button>
    </aside>
  );
}
