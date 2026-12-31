"use client";
import { useState } from "react";
import { api } from "@/lib/api-client";

type CareStatus = "new" | "watch" | "in_progress" | "resolved" | "closed";
type CarePriority = "low" | "normal" | "high" | "urgent";
type ContactChannel = "phone" | "email" | "chat" | "other";
type ContactOutcome =
  | "reached"
  | "no_answer"
  | "callback"
  | "complaint"
  | "other";

type CareAccount = {
  id: string;
  fullName: string;
};

type CareCase = {
  id: string;
  reviewId: string;
  orderId: string;
  customerName: string;
  targetTitle: string;
  triggerRating: number;
  reviewRating: number;
  reviewContent: string;
  status: CareStatus;
  statusName: string;
  priority: CarePriority;
  priorityName: string;
  assignedTo: string;
  assigneeName: string;
  dueAt: string | null;
  overdue: boolean;
  resolution: string;
  complaintId: string;
  version: number;
  isDemo: boolean;
  createdAt: string;
  history: {
    action: string;
    actor: string;
    note: string;
    contactChannel?: ContactChannel | "";
    contactOutcome?: ContactOutcome | "";
    at: string | null;
  }[];
};

type CarePage = {
  cases?: CareCase[];
  accounts?: CareAccount[];
  counts?: {
    new: number;
    watch: number;
    inProgress: number;
    resolved: number;
    closed: number;
  };
  total?: number;
  page?: number;
  pages?: number;
};

const statusOptions: Record<CareStatus, CareStatus[]> = {
  new: ["new", "in_progress", "closed"],
  watch: ["watch", "new", "closed"],
  in_progress: ["in_progress", "resolved", "closed"],
  resolved: ["resolved", "in_progress", "closed"],
  closed: ["closed", "in_progress"]
};

const statusLabels: Record<CareStatus, string> = {
  new: "Mới tiếp nhận",
  watch: "Theo dõi",
  in_progress: "Đang chăm sóc",
  resolved: "Đã xử lý",
  closed: "Đã đóng"
};

const priorityLabels: Record<CarePriority, string> = {
  low: "Thấp",
  normal: "Bình thường",
  high: "Cao",
  urgent: "Khẩn cấp"
};

const contactChannelLabels: Record<ContactChannel, string> = {
  phone: "Điện thoại",
  email: "Email",
  chat: "Chat",
  other: "Khác"
};

const contactOutcomeLabels: Record<ContactOutcome, string> = {
  reached: "Đã liên hệ được",
  no_answer: "Chưa liên hệ được",
  callback: "Hẹn gọi lại",
  complaint: "Khách đề nghị lập khiếu nại",
  other: "Kết quả khác"
};

const historyActionLabels: Record<string, string> = {
  created_from_low_review: "Tạo hồ sơ từ đánh giá thấp",
  added_to_watchlist: "Đưa vào danh sách theo dõi",
  watch_escalated_to_care: "Nâng từ theo dõi lên chăm sóc",
  care_reopened_from_review: "Mở lại hồ sơ chăm sóc",
  watch_closed_after_rating_change:
    "Kết thúc theo dõi sau khi khách sửa đánh giá",
  contact_logged: "Ghi nhận liên hệ",
  converted_to_complaint: "Chuyển thành khiếu nại",
  status_changed: "Cập nhật trạng thái",
  assigned: "Cập nhật phân công",
  priority_changed: "Cập nhật mức ưu tiên",
  note_added: "Ghi chú xử lý",
  review_updated: "Khách cập nhật đánh giá"
};

const dateLabel = (value: string | null) => {
  if (!value) return "Chưa đặt hạn";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Chưa đặt hạn"
    : new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
};

function ReviewCareCard({
  item,
  accounts,
  onSaved
}: {
  item: CareCase;
  accounts: CareAccount[];
  onSaved: () => void;
}) {
  const [status, setStatus] = useState<CareStatus>(item.status);
  const [priority, setPriority] = useState<CarePriority>(item.priority);
  const [assignedTo, setAssignedTo] = useState(item.assignedTo);
  const [note, setNote] = useState("");
  const [contactChannel, setContactChannel] = useState<ContactChannel>("phone");
  const [contactOutcome, setContactOutcome] =
    useState<ContactOutcome>("reached");
  const [contactNote, setContactNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await api(`/admin/review/care/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          priority,
          assignedTo,
          note,
          resolution: status === "resolved" ? note : item.resolution,
          version: item.version
        })
      });
      onSaved();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Chưa lưu được hồ sơ."
      );
    } finally {
      setSaving(false);
    }
  };

  const recordContact = async () => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api(`/admin/review/care/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          contact: {
            channel: contactChannel,
            outcome: contactOutcome,
            note: contactNote
          },
          version: item.version
        })
      });
      setContactNote("");
      setNotice("Đã ghi nhận lần liên hệ.");
      onSaved();
    } catch (contactError) {
      setError(
        contactError instanceof Error
          ? contactError.message
          : "Chưa ghi nhận được lần liên hệ."
      );
    } finally {
      setSaving(false);
    }
  };

  const convertToComplaint = async () => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api(`/admin/review/care/${item.id}/complaint`, {
        method: "POST",
        body: JSON.stringify({ version: item.version })
      });
      setNotice("Đã chuyển hồ sơ thành khiếu nại.");
      onSaved();
    } catch (convertError) {
      setError(
        convertError instanceof Error
          ? convertError.message
          : "Chưa chuyển được thành khiếu nại."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="review-care-card">
      <div className="review-care-card-heading">
        <div>
          <div className="review-care-kicker">
            {item.customerName} · Đơn {item.orderId.slice(-8)}
          </div>
          <h2>{item.targetTitle}</h2>
        </div>
        <span className={`review-care-status is-${item.status}`}>
          {item.statusName}
        </span>
      </div>
      <div className="review-care-review">
        <div
          className="review-care-rating"
          aria-label={`${item.reviewRating} trên 5 sao`}
        >
          <span>
            {"★".repeat(item.reviewRating)}
            {"☆".repeat(5 - item.reviewRating)}
          </span>
          <strong>{item.reviewRating}/5 sao</strong>
          {item.triggerRating !== item.reviewRating && (
            <small>(hồ sơ được mở từ đánh giá {item.triggerRating} sao)</small>
          )}
        </div>
        <p>{item.reviewContent}</p>
      </div>
      <div className="review-care-meta">
        <span className={item.overdue ? "is-overdue" : ""}>
          Hạn chăm sóc: {dateLabel(item.dueAt)}
          {item.overdue ? " · Quá hạn" : ""}
        </span>
        <span>Phụ trách hiện tại: {item.assigneeName}</span>
        {item.complaintId && (
          <span>Đã chuyển thành khiếu nại · {item.complaintId.slice(-8)}</span>
        )}
        {item.isDemo && <span className="review-care-demo">Dữ liệu mẫu</span>}
      </div>
      <div className="review-care-controls">
        <label>
          Trạng thái
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as CareStatus)}
          >
            {statusOptions[item.status].map((option) => (
              <option
                value={option}
                key={option}
              >
                {statusLabels[option]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mức ưu tiên
          <select
            value={priority}
            onChange={(event) =>
              setPriority(event.target.value as CarePriority)
            }
          >
            {(Object.keys(priorityLabels) as CarePriority[]).map((option) => (
              <option
                value={option}
                key={option}
              >
                {priorityLabels[option]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Phân công
          <select
            value={assignedTo}
            onChange={(event) => setAssignedTo(event.target.value)}
          >
            <option value="">Chưa phân công</option>
            {accounts.map((account) => (
              <option
                value={account.id}
                key={account.id}
              >
                {account.fullName}
              </option>
            ))}
          </select>
        </label>
        <label className="review-care-note">
          Ghi chú xử lý{status === "resolved" ? " · bắt buộc khi hoàn tất" : ""}
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="Ghi ngắn gọn nội dung đã trao đổi với khách hoặc bước tiếp theo"
          />
        </label>
      </div>
      <div className="review-care-contact">
        <label>
          Kênh liên hệ
          <select
            value={contactChannel}
            onChange={(event) =>
              setContactChannel(event.target.value as ContactChannel)
            }
          >
            {(Object.keys(contactChannelLabels) as ContactChannel[]).map(
              (option) => (
                <option
                  value={option}
                  key={option}
                >
                  {contactChannelLabels[option]}
                </option>
              )
            )}
          </select>
        </label>
        <label>
          Kết quả liên hệ
          <select
            value={contactOutcome}
            onChange={(event) =>
              setContactOutcome(event.target.value as ContactOutcome)
            }
          >
            {(Object.keys(contactOutcomeLabels) as ContactOutcome[]).map(
              (option) => (
                <option
                  value={option}
                  key={option}
                >
                  {contactOutcomeLabels[option]}
                </option>
              )
            )}
          </select>
        </label>
        <label>
          Ghi chú lần liên hệ
          <input
            value={contactNote}
            onChange={(event) => setContactNote(event.target.value)}
            maxLength={1000}
            placeholder="Nội dung đã trao đổi hoặc việc cần làm tiếp"
          />
        </label>
        <button
          className="btn btn-outline"
          type="button"
          disabled={saving}
          onClick={() => void recordContact()}
        >
          Ghi nhận liên hệ
        </button>
      </div>
      {!!item.history?.length && (
        <ol className="review-care-history">
          {item.history
            .slice(-5)
            .reverse()
            .map((event, index) => (
              <li key={`${event.at || "event"}-${index}`}>
                <strong>
                  {historyActionLabels[event.action] || "Cập nhật hồ sơ"}
                </strong>
                {event.contactChannel && event.contactOutcome && (
                  <span>
                    {contactChannelLabels[event.contactChannel]} ·{" "}
                    {contactOutcomeLabels[event.contactOutcome]}
                  </span>
                )}
                {event.note && <p>{event.note}</p>}
                {event.at && (
                  <time dateTime={event.at}>{dateLabel(event.at)}</time>
                )}
              </li>
            ))}
        </ol>
      )}
      {notice && (
        <p
          className="review-care-notice"
          role="status"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          className="review-care-error"
          role="alert"
        >
          {error}
        </p>
      )}
      <div className="review-care-actions">
        <span>Cập nhật {dateLabel(item.createdAt)}</span>
        <div>
          {!item.complaintId && (
            <button
              className="btn btn-outline"
              type="button"
              disabled={saving || item.isDemo}
              onClick={() => void convertToComplaint()}
            >
              Chuyển thành khiếu nại
            </button>
          )}
          <button
            className="btn btn-primary"
            type="button"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? "Đang lưu…" : "Lưu cập nhật"}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function ReviewCareAdmin({ initial }: { initial: CarePage }) {
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const reload = async (
    nextPage = page,
    nextStatus = status,
    nextKeyword = keyword
  ) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      page: String(nextPage),
      status: nextStatus
    });
    if (nextKeyword.trim()) params.set("keyword", nextKeyword.trim());
    try {
      const result = await api<CarePage>(
        `/admin/review/care?${params.toString()}`
      );
      setData(result.data || {});
      setPage(result.data?.page || 1);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Chưa tải được danh sách."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="review-care-admin">
      <div className="review-care-summary">
        <div>
          <strong>{data.counts?.new || 0}</strong>
          <span>Mới tiếp nhận</span>
        </div>
        <div>
          <strong>{data.counts?.watch || 0}</strong>
          <span>Theo dõi</span>
        </div>
        <div>
          <strong>{data.counts?.inProgress || 0}</strong>
          <span>Đang chăm sóc</span>
        </div>
        <div>
          <strong>{data.counts?.resolved || 0}</strong>
          <span>Đã xử lý</span>
        </div>
        <div>
          <strong>{data.counts?.closed || 0}</strong>
          <span>Đã đóng</span>
        </div>
      </div>
      <form
        className="review-care-filters"
        onSubmit={(event) => {
          event.preventDefault();
          void reload(1, status, keyword);
        }}
      >
        <label>
          Tìm khách, tour hoặc nội dung đánh giá
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            maxLength={100}
            placeholder="Nhập từ khóa"
          />
        </label>
        <label>
          Trạng thái
          <select
            value={status}
            onChange={(event) => {
              const value = event.target.value;
              setStatus(value);
              void reload(1, value, keyword);
            }}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="new">Mới tiếp nhận</option>
            <option value="watch">Theo dõi</option>
            <option value="in_progress">Đang chăm sóc</option>
            <option value="resolved">Đã xử lý</option>
            <option value="closed">Đã đóng</option>
          </select>
        </label>
        <button
          className="btn btn-outline"
          type="submit"
          disabled={loading}
        >
          {loading ? "Đang tải…" : "Tìm kiếm"}
        </button>
      </form>
      {error && (
        <p
          className="review-care-error"
          role="alert"
        >
          {error}
        </p>
      )}
      {(data.cases || []).length === 0 ? (
        <div className="review-care-empty">
          Chưa có hồ sơ chăm sóc đánh giá phù hợp.
        </div>
      ) : (
        <div className="review-care-list">
          {(data.cases || []).map((item) => (
            <ReviewCareCard
              key={item.id}
              item={item}
              accounts={data.accounts || []}
              onSaved={() => void reload()}
            />
          ))}
        </div>
      )}
      {(data.pages || 1) > 1 && (
        <div className="review-care-pagination">
          <button
            className="btn btn-outline"
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => void reload(page - 1)}
          >
            Trang trước
          </button>
          <span>
            Trang {page} / {data.pages} · {data.total} hồ sơ
          </span>
          <button
            className="btn btn-outline"
            type="button"
            disabled={page >= (data.pages || 1) || loading}
            onClick={() => void reload(page + 1)}
          >
            Trang sau
          </button>
        </div>
      )}
    </section>
  );
}
