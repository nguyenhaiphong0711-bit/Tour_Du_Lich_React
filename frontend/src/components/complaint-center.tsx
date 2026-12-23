"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type Complaint = {
  id: string;
  orderId: string;
  subject: string;
  content: string;
  response: string;
  status: string;
  version: number;
  createdAt: string;
};
type Order = { id: string; code: string };

const labels: Record<string, string> = {
  pending: "Chờ tiếp nhận",
  processing: "Đang xử lý",
  resolved: "Đã giải quyết",
  rejected: "Đã từ chối"
};

export function CustomerComplaints({ orders }: { orders: Order[] }) {
  const [items, setItems] = useState<Complaint[]>([]);
  const [orderId, setOrderId] = useState("");
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await api<Complaint[]>("/complaints");
    setItems(result.data || []);
  }, []);

  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await api("/complaints", {
        method: "POST",
        body: JSON.stringify({ orderId, subject, content })
      });
      setSubject("");
      setContent("");
      setMessage("Đã gửi khiếu nại.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không gửi được.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel workflow-panel">
      <h2>Khiếu nại và hỗ trợ</h2>
      <form
        className="phone-order-grid"
        onSubmit={submit}
      >
        <label>
          Đơn hàng
          <select
            required
            value={orderId}
            onChange={(event) => setOrderId(event.target.value)}
          >
            <option value="">Chọn đơn</option>
            {orders.map((order) => (
              <option
                key={order.id}
                value={order.id}
              >
                {order.code}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tiêu đề
          <input
            required
            minLength={5}
            maxLength={120}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
        </label>
        <label>
          Nội dung
          <textarea
            required
            minLength={10}
            maxLength={3000}
            value={content}
            onChange={(event) => setContent(event.target.value)}
          />
        </label>
        <button disabled={busy}>Gửi khiếu nại</button>
      </form>
      {message && <p role="status">{message}</p>}
      {items.map((item) => (
        <article
          className="business-row"
          key={item.id}
        >
          <strong>
            {item.subject} · {labels[item.status]}
          </strong>
          <p>{item.content}</p>
          {item.response && <p>Phản hồi · {item.response}</p>}
        </article>
      ))}
    </section>
  );
}

export function AdminComplaints() {
  const [items, setItems] = useState<Complaint[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("");
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await api<{ items: Complaint[]; total: number }>(
      "/admin/operations/complaints?page=" + page + "&status=" + status
    );
    setItems(result.data?.items || []);
    setTotal(result.data?.total || 0);
  }, [page, status]);

  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [load]);

  const update = async (item: Complaint, next: string) => {
    setBusy(true);
    setMessage("");
    try {
      await api("/admin/operations/complaints/" + item.id, {
        method: "PATCH",
        body: JSON.stringify({
          status: next,
          response: responses[item.id] || "",
          version: item.version
        })
      });
      setMessage("Đã cập nhật khiếu nại.");
      await load();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không cập nhật được."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel workflow-panel">
      <h2>Quản lý khiếu nại</h2>
      <select
        value={status}
        onChange={(event) => {
          setStatus(event.target.value);
          setPage(1);
        }}
      >
        <option value="">Tất cả trạng thái</option>
        {Object.entries(labels).map(([key, label]) => (
          <option
            key={key}
            value={key}
          >
            {label}
          </option>
        ))}
      </select>
      {message && <p role="status">{message}</p>}
      {!items.length && <p>Chưa có khiếu nại.</p>}
      {items.map((item) => (
        <article
          className="business-row"
          key={item.id}
        >
          <strong>
            {item.subject} · {labels[item.status]}
          </strong>
          <p>Đơn · {item.orderId}</p>
          <p>{item.content}</p>
          {item.response && <p>Phản hồi · {item.response}</p>}
          {["pending", "processing"].includes(item.status) && (
            <>
              <textarea
                placeholder="Nội dung phản hồi"
                maxLength={3000}
                value={responses[item.id] || ""}
                onChange={(event) =>
                  setResponses({ ...responses, [item.id]: event.target.value })
                }
              />
              {item.status === "pending" && (
                <button
                  disabled={busy}
                  onClick={() => void update(item, "processing")}
                >
                  Tiếp nhận
                </button>
              )}
              {item.status === "processing" && (
                <button
                  disabled={busy || !responses[item.id]?.trim()}
                  onClick={() => void update(item, "resolved")}
                >
                  Giải quyết
                </button>
              )}
              <button
                disabled={busy || !responses[item.id]?.trim()}
                onClick={() => void update(item, "rejected")}
              >
                Từ chối
              </button>
            </>
          )}
        </article>
      ))}
      <button
        disabled={page <= 1}
        onClick={() => setPage(page - 1)}
      >
        Trang trước
      </button>
      <span>
        {" "}
        Trang {page} · {total} khiếu nại{" "}
      </span>
      <button
        disabled={page * 30 >= total}
        onClick={() => setPage(page + 1)}
      >
        Trang sau
      </button>
    </section>
  );
}
