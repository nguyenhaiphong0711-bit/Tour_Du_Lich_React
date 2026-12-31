"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type HistoryEvent = {
  status: string;
  response: string;
  action?: string;
  at?: string | null;
};

type Complaint = {
  id: string;
  code?: string;
  orderId: string;
  orderCode: string;
  category?: string;
  categoryName?: string;
  customerName?: string;
  customerPhone?: string;
  subject: string;
  content: string;
  response: string;
  status: string;
  priority?: "low" | "normal" | "medium" | "high" | "urgent";
  priorityName?: string;
  assignedTo?: string;
  assigneeName?: string;
  dueAt?: string | null;
  overdue?: boolean;
  isDemo?: boolean;
  internalNotes?: {
    actor: string;
    actorName: string;
    note: string;
    at?: string | null;
  }[];
  escalatedTo?: string;
  escalatedToName?: string;
  escalatedBy?: string;
  escalationReason?: string;
  escalatedAt?: string | null;
  version: number;
  createdAt: string;
  updatedAt?: string;
  history: HistoryEvent[];
};

type ComplaintResult = {
  items: Complaint[];
  accounts?: { id: string; fullName: string }[];
  escalationAccounts?: { id: string; fullName: string }[];
  counts?: {
    pending: number;
    processing: number;
    resolved: number;
    rejected: number;
  };
  metrics?: {
    openCount: number;
    overdueCount: number;
    overdueRate: number;
    averageHours: number;
  };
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
const categoryLabels: Record<string, string> = {
  hotel: "Khách sạn",
  transport: "Xe và phương tiện",
  service: "Dịch vụ",
  guide: "Hướng dẫn viên",
  itinerary: "Lịch trình",
  other: "Khác"
};
const priorityOptions = [
  { value: "urgent", label: "Khẩn cấp" },
  { value: "high", label: "Cao" },
  { value: "medium", label: "Trung bình" },
  { value: "low", label: "Thấp" }
];

const formatDate = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "Thời gian chưa có";

const dateTimeLocalValue = (value?: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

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
  const [category, setCategory] = useState("other");
  const [reopenReasons, setReopenReasons] = useState<Record<string, string>>(
    {}
  );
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
        body: JSON.stringify({ orderId, subject, content, category })
      });
      setSubject("");
      setContent("");
      setCategory("other");
      setPage(1);
      setSuccess("Đã gửi khiếu nại. Bạn có thể theo dõi tiến độ bên dưới.");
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

  const reopen = async (item: Complaint) => {
    const reason = String(reopenReasons[item.id] || "").trim();
    if (reason.length < 10) {
      setError("Vui lòng mô tả ít nhất 10 ký tự về kết quả bạn chưa hài lòng.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api(`/complaints/${item.id}/reopen`, {
        method: "POST",
        body: JSON.stringify({ version: item.version, reason })
      });
      setReopenReasons((current) => ({ ...current, [item.id]: "" }));
      setSuccess("Đã gửi yêu cầu mở lại khiếu nại.");
      await load();
    } catch (reopenError) {
      setError(
        reopenError instanceof Error
          ? reopenError.message
          : "Không mở lại được khiếu nại. Bạn tải lại trang giúp mình."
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
          Nhóm vấn đề
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {Object.entries(categoryLabels).map(([key, label]) => (
              <option
                key={key}
                value={key}
              >
                {label}
              </option>
            ))}
          </select>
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
            placeholder="Mô tả rõ vấn đề và điều bạn mong muốn được hỗ trợ."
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
                    {item.code ? item.code + " · " : ""}Đơn{" "}
                    {item.orderCode || "đã lưu"}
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
              <p className="complaint-category">
                {categoryLabels[item.category || "other"] || "Khác"}
              </p>
              {item.dueAt &&
                !["resolved", "rejected"].includes(item.status) && (
                  <p className="complaint-created">
                    Dự kiến phản hồi trước {formatDate(item.dueAt)}
                  </p>
                )}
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
              {["resolved", "rejected"].includes(item.status) && (
                <div className="complaint-reopen">
                  <label>
                    Bạn chưa hài lòng với kết quả? Nêu lý do để đề nghị mở lại.
                    <textarea
                      minLength={10}
                      maxLength={1000}
                      value={reopenReasons[item.id] || ""}
                      onChange={(event) =>
                        setReopenReasons((current) => ({
                          ...current,
                          [item.id]: event.target.value
                        }))
                      }
                    />
                  </label>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      String(reopenReasons[item.id] || "").trim().length < 10
                    }
                    onClick={() => void reopen(item)}
                  >
                    Mở lại khiếu nại
                  </button>
                </div>
              )}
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
  const [priority, setPriority] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [keyword, setKeyword] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [internalNotes, setInternalNotes] = useState<Record<string, string>>(
    {}
  );
  const [priorities, setPriorities] = useState<Record<string, string>>({});
  const [categories, setCategories] = useState<Record<string, string>>({});
  const [assignees, setAssignees] = useState<Record<string, string>>({});
  const [dueDates, setDueDates] = useState<Record<string, string>>({});
  const [escalationTargets, setEscalationTargets] = useState<
    Record<string, string>
  >({});
  const [escalationReasons, setEscalationReasons] = useState<
    Record<string, string>
  >({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page) });
    if (status) params.set("status", status);
    if (priority) params.set("priority", priority);
    if (categoryFilter) params.set("category", categoryFilter);
    if (searchTerm.trim()) params.set("keyword", searchTerm.trim());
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
  }, [page, status, priority, categoryFilter, searchTerm]);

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
          response: responses[item.id] || item.response || "",
          priority: priorities[item.id] || item.priority || "medium",
          category: categories[item.id] || item.category || "other",
          assignedTo: assignees[item.id] ?? item.assignedTo ?? "",
          ...(internalNotes[item.id]?.trim()
            ? { internalNote: internalNotes[item.id].trim() }
            : {}),
          ...(dueDates[item.id]
            ? { dueAt: new Date(dueDates[item.id]).toISOString() }
            : {}),
          version: item.version
        })
      });
      setMessage("Đã cập nhật khiếu nại.");
      setResponses((current) => ({ ...current, [item.id]: "" }));
      setInternalNotes((current) => ({ ...current, [item.id]: "" }));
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

  const escalate = async (item: Complaint) => {
    const toAccountId = escalationTargets[item.id] || "";
    const reason = String(escalationReasons[item.id] || "").trim();
    if (!toAccountId || reason.length < 10) {
      setError("Chọn quản lý và ghi rõ lý do chuyển cấp ít nhất 10 ký tự.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api(`/admin/operations/complaints/${item.id}/escalate`, {
        method: "POST",
        body: JSON.stringify({ toAccountId, reason, version: item.version })
      });
      setMessage("Đã chuyển khiếu nại cho quản lý.");
      setEscalationReasons((current) => ({ ...current, [item.id]: "" }));
      await load();
    } catch (escalationError) {
      setError(
        escalationError instanceof Error
          ? escalationError.message
          : "Không chuyển cấp được khiếu nại. Hãy tải lại trạng thái mới nhất."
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

      <div className="complaint-summary">
        <div>
          <strong>{data.counts?.pending || 0}</strong>
          <span>Chờ tiếp nhận</span>
        </div>
        <div>
          <strong>{data.counts?.processing || 0}</strong>
          <span>Đang xử lý</span>
        </div>
        <div>
          <strong>{data.counts?.resolved || 0}</strong>
          <span>Đã giải quyết</span>
        </div>
        <div>
          <strong>{data.counts?.rejected || 0}</strong>
          <span>Đã từ chối</span>
        </div>
        <div>
          <strong>{data.metrics?.openCount || 0}</strong>
          <span>Đang mở</span>
        </div>
        <div>
          <strong>{data.metrics?.overdueCount || 0}</strong>
          <span>Quá hạn ({data.metrics?.overdueRate || 0}%)</span>
        </div>
        <div>
          <strong>{data.metrics?.averageHours || 0} giờ</strong>
          <span>Thời gian xử lý TB</span>
        </div>
      </div>

      <div className="complaint-admin-filters">
        <label className="complaint-filter">
          Tìm khiếu nại
          <input
            value={keyword}
            maxLength={100}
            placeholder="Khách, nội dung hoặc mã đơn"
            onChange={(event) => setKeyword(event.target.value)}
          />
        </label>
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
        <label className="complaint-filter">
          Mức ưu tiên
          <select
            value={priority}
            onChange={(event) => {
              setPriority(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả mức ưu tiên</option>
            <option value="urgent">Khẩn cấp</option>
            <option value="high">Cao</option>
            <option value="medium">Trung bình</option>
            <option value="low">Thấp</option>
          </select>
        </label>
        <label className="complaint-filter">
          Nhóm vấn đề
          <select
            value={categoryFilter}
            onChange={(event) => {
              setCategoryFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả nhóm</option>
            {Object.entries(categoryLabels).map(([key, label]) => (
              <option
                key={key}
                value={key}
              >
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn btn-outline"
          type="button"
          onClick={() => {
            setSearchTerm(keyword.trim());
            setPage(1);
          }}
        >
          Tìm kiếm
        </button>
      </div>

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
                    {item.code ? item.code + " · " : ""}
                    {item.orderCode ? "Đơn " + item.orderCode : "Không còn đơn"}
                    {" · "}
                    {item.customerName || "Khách hàng"}
                    {item.customerPhone ? " · " + item.customerPhone : ""}
                    {item.isDemo && " · Dữ liệu mẫu"}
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
              <p className="complaint-category">
                {categoryLabels[item.category || "other"] || "Khác"}
                {item.escalatedToName
                  ? " · Đã chuyển cấp cho " + item.escalatedToName
                  : ""}
              </p>
              <p className="complaint-created">
                Gửi lúc {formatDate(item.createdAt)}
                {item.dueAt && (
                  <span className={item.overdue ? "complaint-overdue" : ""}>
                    {" · Hạn xử lý " + formatDate(item.dueAt)}
                    {item.overdue ? " · Quá hạn" : ""}
                  </span>
                )}
              </p>
              <p className="complaint-content">{item.content}</p>
              {item.response && (
                <p className="complaint-current-response">
                  <strong>Phản hồi gần nhất:</strong> {item.response}
                </p>
              )}

              <div className="complaint-assignment">
                <label>
                  Nhóm vấn đề
                  <select
                    value={categories[item.id] || item.category || "other"}
                    onChange={(event) =>
                      setCategories((current) => ({
                        ...current,
                        [item.id]: event.target.value
                      }))
                    }
                  >
                    {Object.entries(categoryLabels).map(([key, label]) => (
                      <option
                        key={key}
                        value={key}
                      >
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Mức ưu tiên
                  <select
                    value={priorities[item.id] || item.priority || "medium"}
                    onChange={(event) =>
                      setPriorities((current) => ({
                        ...current,
                        [item.id]: event.target.value
                      }))
                    }
                  >
                    <option value="urgent">Khẩn cấp</option>
                    <option value="high">Cao</option>
                    <option value="medium">Trung bình</option>
                    <option value="low">Thấp</option>
                  </select>
                </label>
                <label>
                  Nhân viên phụ trách
                  <select
                    value={assignees[item.id] ?? item.assignedTo ?? ""}
                    onChange={(event) =>
                      setAssignees((current) => ({
                        ...current,
                        [item.id]: event.target.value
                      }))
                    }
                  >
                    <option value="">Chưa phân công</option>
                    {(data.accounts || []).map((account) => (
                      <option
                        key={account.id}
                        value={account.id}
                      >
                        {account.fullName}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Hạn xử lý
                  <input
                    type="datetime-local"
                    value={dueDates[item.id] || dateTimeLocalValue(item.dueAt)}
                    onChange={(event) =>
                      setDueDates((current) => ({
                        ...current,
                        [item.id]: event.target.value
                      }))
                    }
                  />
                </label>
                <span>
                  Đang phụ trách: {item.assigneeName || "Chưa phân công"} · Ưu
                  tiên {item.priorityName || "Bình thường"}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void update(item, item.status)}
                >
                  Lưu phân công
                </button>
              </div>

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

              {!!item.internalNotes?.length && (
                <details className="complaint-admin-history">
                  <summary>
                    Ghi chú nội bộ ({item.internalNotes.length})
                  </summary>
                  <div className="complaint-internal-notes">
                    {item.internalNotes.map((note, index) => (
                      <article key={item.id + "-note-" + index}>
                        <strong>{note.actorName}</strong>
                        <time dateTime={note.at || undefined}>
                          {formatDate(note.at)}
                        </time>
                        <p>{note.note}</p>
                      </article>
                    ))}
                  </div>
                </details>
              )}

              {["pending", "processing", "resolved", "rejected"].includes(
                item.status
              ) && (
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
                  <label>
                    Ghi chú nội bộ
                    <textarea
                      placeholder="Chỉ nhân viên quản lý xem được"
                      maxLength={1000}
                      value={internalNotes[item.id] || ""}
                      onChange={(event) =>
                        setInternalNotes((current) => ({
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
                    {["resolved", "rejected"].includes(item.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void update(item, "processing")}
                      >
                        Mở lại xử lý
                      </button>
                    )}
                    {["pending", "processing"].includes(item.status) && (
                      <button
                        type="button"
                        disabled={busy || !responses[item.id]?.trim()}
                        onClick={() => void update(item, "rejected")}
                      >
                        Từ chối
                      </button>
                    )}
                  </div>
                </div>
              )}
              {["pending", "processing"].includes(item.status) && (
                <div className="complaint-escalation">
                  <strong>Chuyển cấp cho quản lý</strong>
                  <label>
                    Người nhận
                    <select
                      value={escalationTargets[item.id] || ""}
                      onChange={(event) =>
                        setEscalationTargets((current) => ({
                          ...current,
                          [item.id]: event.target.value
                        }))
                      }
                    >
                      <option value="">Chọn quản lý</option>
                      {(data.escalationAccounts || []).map((account) => (
                        <option
                          key={account.id}
                          value={account.id}
                        >
                          {account.fullName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Lý do chuyển cấp
                    <textarea
                      maxLength={1000}
                      value={escalationReasons[item.id] || ""}
                      onChange={(event) =>
                        setEscalationReasons((current) => ({
                          ...current,
                          [item.id]: event.target.value
                        }))
                      }
                      placeholder="Nêu vấn đề vượt thẩm quyền xử lý"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy || !(data.escalationAccounts || []).length}
                    onClick={() => void escalate(item)}
                  >
                    Chuyển cấp
                  </button>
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
