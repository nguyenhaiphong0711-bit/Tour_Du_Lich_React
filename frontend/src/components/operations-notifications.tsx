"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import Link from "next/link";
import { io } from "socket.io-client";

type Notice = {
  kind: "created" | "paid" | "review_care" | "complaint_escalated";
  id: string;
  code: string;
};
type HistoryItem = {
  id: string;
  kind: "created" | "paid" | "review_care" | "complaint_escalated";
  orderId: string;
  orderCode: string;
  reviewCareId: string;
  reviewTarget: string;
  complaintId: string;
  complaintCode: string;
  readAt: string | null;
  createdAt: string;
};
type HistoryResult = {
  notifications: HistoryItem[];
  total: number;
  unreadCount: number;
  page: number;
  pageCount: number;
};

const titleFor = (kind: Notice["kind"]) => {
  if (kind === "paid") return "Đã thanh toán";
  if (kind === "review_care") return "Đánh giá thấp cần chăm sóc";
  if (kind === "complaint_escalated") return "Khiếu nại được chuyển cấp";
  return "Đơn mới";
};

const hrefFor = (kind: Notice["kind"], id: string) => {
  if (kind === "review_care") return "/admin/review/care";
  if (kind === "complaint_escalated")
    return "/admin/operations/list?tab=complaints";
  return `/admin/order/edit/${id}`;
};

export default function OperationsNotifications({
  enabled
}: {
  enabled: boolean;
}) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<HistoryResult | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadHistory = useCallback(async (nextPage = 1) => {
    setLoading(true);
    setError("");
    try {
      const result = await api<HistoryResult>(
        "/admin/operations/notifications?page=" + nextPage + "&limit=20"
      );
      if (!result.data) throw new Error("Không tải được lịch sử thông báo.");
      setHistory(result.data);
      setPage(nextPage);
    } catch {
      setError("Không tải được lịch sử thông báo. Chị thử lại giúp em.");
    } finally {
      setLoading(false);
    }
  }, []);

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

  useEffect(() => {
    if (open) void loadHistory(page);
  }, [open, loadHistory, page]);

  const markRead = async (id: string) => {
    try {
      await api("/admin/operations/notifications/" + id + "/read", {
        method: "PATCH"
      });
      await loadHistory(page);
    } catch {
      setError("Không cập nhật được trạng thái đã đọc.");
    }
  };

  const markAllRead = async () => {
    try {
      await api("/admin/operations/notifications/read-all", {
        method: "PATCH"
      });
      await loadHistory(page);
    } catch {
      setError("Không cập nhật được trạng thái thông báo.");
    }
  };

  if (!enabled) return null;
  return (
    <>
      <aside
        className="operations-notice"
        aria-label="Thông báo vận hành"
      >
        {notice && (
          <Link
            href={hrefFor(notice.kind, notice.id)}
            onClick={() => setNotice(null)}
          >
            {titleFor(notice.kind)} · {notice.code}
          </Link>
        )}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          Thông báo{history?.unreadCount ? ` (${history.unreadCount})` : ""}
        </button>
        {notice && (
          <button
            type="button"
            aria-label="Đóng thông báo mới"
            onClick={() => setNotice(null)}
          >
            ×
          </button>
        )}
      </aside>
      {open && (
        <section
          className="operations-history panel"
          aria-label="Lịch sử thông báo"
        >
          <header>
            <h2>Lịch sử thông báo</h2>
            <div>
              <button
                type="button"
                onClick={() => void markAllRead()}
              >
                Đánh dấu tất cả đã đọc
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
              >
                Đóng
              </button>
            </div>
          </header>
          {loading && <p>Đang tải thông báo…</p>}
          {error && <p role="alert">{error}</p>}
          {!loading && !error && !history?.notifications.length && (
            <p>Chưa có thông báo.</p>
          )}
          {history?.notifications.map((item) => (
            <article
              key={item.id}
              className="operations-history-item"
            >
              <Link
                href={hrefFor(
                  item.kind,
                  item.kind === "review_care" ? item.reviewCareId : item.orderId
                )}
                onClick={() => {
                  if (!item.readAt) void markRead(item.id);
                }}
              >
                <strong>
                  {titleFor(item.kind)} ·{" "}
                  {item.kind === "review_care"
                    ? item.reviewTarget
                    : item.kind === "complaint_escalated"
                      ? item.complaintCode
                      : item.orderCode}
                </strong>
                <time dateTime={item.createdAt}>
                  {new Date(item.createdAt).toLocaleString("vi-VN")}
                </time>
              </Link>
              {!item.readAt && (
                <button
                  type="button"
                  onClick={() => void markRead(item.id)}
                >
                  Đánh dấu đã đọc
                </button>
              )}
            </article>
          ))}
          {!!history && history.pageCount > 1 && (
            <footer className="operations-history-pagination">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => void loadHistory(page - 1)}
              >
                Trang trước
              </button>
              <span>
                Trang {page} / {history.pageCount}
              </span>
              <button
                type="button"
                disabled={page >= history.pageCount || loading}
                onClick={() => void loadHistory(page + 1)}
              >
                Trang sau
              </button>
            </footer>
          )}
        </section>
      )}
    </>
  );
}
