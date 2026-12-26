"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type HistoryEvent = {
  status: string;
  response: string;
  at?: string | null;
};

type Complaint = {
  id: string;
  orderId: string;
  orderCode: string;
  customerName?: string;
  customerPhone?: string;
  subject: string;
  content: string;
  response: string;
  status: string;
  version: number;
  createdAt: string;
  updatedAt?: string;
  history: HistoryEvent[];
};

type ComplaintResult = {
  items: Complaint[];
  total: number;
  page: number;
  pageSize: number;
};
type Order = { id: string; code: string };
type Filter = "" | "pending" | "processing" | "resolved" | "rejected";

const labels: Record<string, string> = {
  pending: "Chờ tiếp nhận",
  processing: "Đang xử lý",
  resolved: "Đã giải quyết",
  rejected: "Đã từ chối"
};

const formatDate = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "Thời gian chưa có";

const labelFor = (status: string) => labels[status] || "Đang cập nhật";

export function CustomerComplaints({ orders }: { orders: Order[] }) {
  const [data, setData] = useState<ComplaintResult>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 20
  });
  const [orderId, setOrderId] = useState("");
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [page, setPage] = useState(1);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await api<ComplaintResult>("/complaints?page=" + page);
    setData(
      result.data || {
        items: [],
        total: 0,
        page,
        pageSize: 20
      }
    );
  }, [page]);

  useEffect(() => {
    setLoading(true);
    setError("");
    void load()
      .catch((loadError) => {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Không tải được danh sách khiếu nại."
        );
      })
      .finally(() => setLoading(false));
  }, [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!orders.some((order) => order.id === orderId)) {
      setError("Chọn một đơn đặt tour của tài khoản trước khi gửi.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api("/complaints", {
        method: "POST",
        body: JSON.stringify({ orderId, subject, content })
      });
      setSubject("");
      setContent("");
      setPage(1);
      setSuccess("Đã gửi khiếu nại. Chị có thể theo dõi tiến độ bên dưới.");
      if (page === 1) {
        try {
          await load();
        } catch {
          setError("Khiếu nại đã được gửi; danh sách chưa tải lại được.");
        }
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Không gửi được khiếu nại."
      );
    } finally {
      setBusy(false);
    }
  };

  const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <section className="panel workflow-panel complaint-panel">
      <div className="complaint-heading">
        <span className="receivables-eyebrow">HỖ TRỢ ĐƠN ĐẶT TOUR</span>
        <h2>Khiếu nại và hỗ trợ</h2>
        <p>
          Gửi nội dung cần hỗ trợ và theo dõi các lần cập nhật của nhân viên.
        </p>
      </div>

      <form
        className="phone-order-grid complaint-form"
        onSubmit={submit}
      >
        <label>
          Đơn đặt tour
          <select
            required
            value={orderId}
            disabled={!orders.length || busy}
            onChange={(event) => setOrderId(event.target.value)}
          >
            <option value="">
              {orders.length ? "Chọn đơn đặt tour" : "Tài khoản chưa có đơn"}
            </option>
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
            placeholder="Ví dụ: Cần hỗ trợ thay đổi thông tin"
          />
          <small>{subject.length}/120 ký tự</small>
        </label>
        <label>
          Nội dung khiếu nại
          <textarea
            required
            minLength={10}
            maxLength={3000}
            rows={5}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Mô tả rõ vấn đề và điều chị mong muốn được hỗ trợ."
          />
          <small>{content.length}/3000 ký tự</small>
        </label>
        <button disabled={busy || !orders.length}>
          {busy ? "Đang gửi..." : "Gửi khiếu nại"}
        </button>
      </form>

      {success && (
        <p
          className="complaint-success"
          role="status"
        >
          {success}
        </p>
      )}
      {error && (
        <p
          className="complaint-error"
          role="alert"
        >
          {error}
        </p>
      )}

      <div className="complaint-list-heading">
        <div>
          <h3>Lịch sử khiếu nại</h3>
          <p>{data.total} yêu cầu của tài khoản</p>
        </div>
      </div>

      {loading ? (
        <p
          className="complaint-empty"
          role="status"
        >
          Đang tải khiếu nại...
        </p>
      ) : data.items.length === 0 ? (
        <p className="complaint-empty">
          Chưa có khiếu nại. Khi gửi yêu cầu mới, nội dung và tiến độ sẽ hiện ở
          đây.
        </p>
      ) : (
        <div className="complaint-list">
          {data.items.map((item) => (
            <article
              className="complaint-card"
              key={item.id}
            >
              <header className="complaint-card-heading">
                <div>
                  <span className="complaint-order">
                    Đơn {item.orderCode || "đã lưu"}
                  </span>
                  <h4>{item.subject}</h4>
                </div>
                <span
                  role="status"
                  className={"complaint-status is-" + item.status}
                  aria-label={"Trạng thái: " + labelFor(item.status)}
                >
                  {labelFor(item.status)}
                </span>
              </header>
              <p className="complaint-content">{item.content}</p>
              <div
                className="complaint-timeline"
                aria-label="Tiến độ xử lý"
              >
                {item.history.map((event, index) => (
                  <div
                    className="complaint-timeline-item"
                    key={item.id + "-" + index}
                  >
                    <span
                      className="complaint-timeline-dot"
                      aria-hidden="true"
                    />
                    <div>
                      <strong>{labelFor(event.status)}</strong>
                      <time dateTime={event.at || undefined}>
                        {formatDate(event.at)}
                      </time>
                      {event.response && <p>{event.response}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      <footer className="complaint-pagination">
        <span>
          Trang {page} / {pageCount}
        </span>
        <div>
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => current - 1)}
          >
            Trang trước
          </button>
          <button
            type="button"
            disabled={page >= pageCount || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            Trang sau
          </button>
        </div>
      </footer>
    </section>
  );
}

export function AdminComplaints() {
  const [data, setData] = useState<ComplaintResult>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 30
  });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<Filter>("");
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page) });
    if (status) params.set("status", status);
    const result = await api<ComplaintResult>(
      "/admin/operations/complaints?" + params.toString()
    );
    setData(
      result.data || {
        items: [],
        total: 0,
        page,
        pageSize: 30
      }
    );
  }, [page, status]);

  useEffect(() => {
    setLoading(true);
    setError("");
    void load()
      .catch((loadError) => {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Không tải được khiếu nại."
        );
      })
      .finally(() => setLoading(false));
  }, [load]);

  const update = async (item: Complaint, next: string) => {
    setBusy(true);
    setError("");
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
      setMessage("Đã cập nhật khiếu nại và gửi thông báo cho khách.");
      setResponses((current) => ({ ...current, [item.id]: "" }));
      await load();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Không cập nhật được. Hãy tải lại trạng thái mới nhất."
      );
    } finally {
      setBusy(false);
    }
  };

  const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <section className="panel workflow-panel complaint-admin-panel">
      <div className="complaint-heading">
        <span className="receivables-eyebrow">VẬN HÀNH VÀ CRM</span>
        <h2>Quản lý khiếu nại</h2>
        <p>Tiếp nhận, xử lý và lưu lại từng phản hồi gửi tới khách hàng.</p>
      </div>

      <label className="complaint-filter">
        Lọc trạng thái
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as Filter);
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
      </label>

      {message && (
        <p
          className="complaint-success"
          role="status"
        >
          {message}
        </p>
      )}
      {error && (
        <p
          className="complaint-error"
          role="alert"
        >
          {error}
        </p>
      )}
      {loading ? (
        <p
          className="complaint-empty"
          role="status"
        >
          Đang tải khiếu nại...
        </p>
      ) : data.items.length === 0 ? (
        <p className="complaint-empty">Không có khiếu nại theo bộ lọc.</p>
      ) : (
        <div className="complaint-list">
          {data.items.map((item) => (
            <article
              className="complaint-card"
              key={item.id}
            >
              <header className="complaint-card-heading">
                <div>
                  <span className="complaint-order">
                    {item.orderCode ? "Đơn " + item.orderCode : "Không còn đơn"}
                    {" · "}
                    {item.customerName || "Khách hàng"}
                    {item.customerPhone ? " · " + item.customerPhone : ""}
                  </span>
                  <h3>{item.subject}</h3>
                </div>
                <span
                  role="status"
                  className={"complaint-status is-" + item.status}
                >
                  {labelFor(item.status)}
                </span>
              </header>
              <p className="complaint-created">
                Gửi lúc {formatDate(item.createdAt)}
              </p>
              <p className="complaint-content">{item.content}</p>

              <details className="complaint-admin-history">
                <summary>Lịch sử xử lý ({item.history.length})</summary>
                <div className="complaint-timeline">
                  {item.history.map((event, index) => (
                    <div
                      className="complaint-timeline-item"
                      key={item.id + "-admin-" + index}
                    >
                      <span
                        className="complaint-timeline-dot"
                        aria-hidden="true"
                      />
                      <div>
                        <strong>{labelFor(event.status)}</strong>
                        <time dateTime={event.at || undefined}>
                          {formatDate(event.at)}
                        </time>
                        {event.response && <p>{event.response}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </details>

              {["pending", "processing"].includes(item.status) && (
                <div className="complaint-admin-actions">
                  <label>
                    Nội dung phản hồi
                    <textarea
                      placeholder="Nhập nội dung phản hồi cho khách"
                      maxLength={3000}
                      value={responses[item.id] || ""}
                      onChange={(event) =>
                        setResponses((current) => ({
                          ...current,
                          [item.id]: event.target.value
                        }))
                      }
                    />
                  </label>
                  <div>
                    {item.status === "pending" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void update(item, "processing")}
                      >
                        Tiếp nhận
                      </button>
                    )}
                    {item.status === "processing" && (
                      <button
                        type="button"
                        disabled={busy || !responses[item.id]?.trim()}
                        onClick={() => void update(item, "resolved")}
                      >
                        Giải quyết
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy || !responses[item.id]?.trim()}
                      onClick={() => void update(item, "rejected")}
                    >
                      Từ chối
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <footer className="complaint-pagination">
        <span>
          {data.total} khiếu nại · Trang {page} / {pageCount}
        </span>
        <div>
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => current - 1)}
          >
            Trang trước
          </button>
          <button
            type="button"
            disabled={page >= pageCount || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            Trang sau
          </button>
        </div>
      </footer>
    </section>
  );
}
