"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type FeedbackItem = {
  id: string;
  orderId: string;
  guidePartnerId: string;
  guideName: string;
  tourName: string;
  departureDate: string | null;
  customerName: string;
  rating: number;
  punctuality: number;
  communication: number;
  professionalism: number;
  safety: number;
  content: string;
  status: string;
  statusName: string;
  adminResponse: string;
  respondedAt: string | null;
  version: number;
  isDemo: boolean;
  createdAt: string;
};
type FeedbackResult = {
  items: FeedbackItem[];
  counts: Record<string, number>;
  summary: { total: number; averageRating: number; lowRating: number };
  total: number;
  page: number;
  pageSize: number;
  guidePerformance?: GuidePerformance[];
};
type GuidePerformance = {
  guidePartnerId: string;
  guideName: string;
  trips: number;
  passengersServed: number;
  feedbackCount: number;
  averageRating: number;
  complaintCount: number;
  incidentCount: number;
  resolvedIncidentCount: number;
  completionRate: number;
};
const statusLabels: Record<string, string> = {
  published: "Đang hiển thị",
  under_review: "Đang xem xét",
  hidden: "Đã ẩn"
};
const dimensions = [
  ["punctuality", "Đúng giờ"],
  ["communication", "Giao tiếp"],
  ["professionalism", "Chuyên nghiệp"],
  ["safety", "An toàn"]
] as const;
const dateLabel = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "Chưa có ngày";

function ReviewCard({
  item,
  onSave
}: {
  item: FeedbackItem;
  onSave: (status: string, response: string) => Promise<void>;
}) {
  const [status, setStatus] = useState(item.status);
  const [response, setResponse] = useState(item.adminResponse);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setStatus(item.status);
    setResponse(item.adminResponse);
  }, [item.status, item.adminResponse]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await onSave(status, response);
      setNotice("Đã lưu trạng thái và phản hồi.");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Không lưu được phản hồi."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="guide-feedback-admin-card">
      <header>
        <div>
          <span className="receivables-eyebrow">
            {item.isDemo ? "DỮ LIỆU MẪU · " : ""}
            {item.orderId} · Gửi {dateLabel(item.createdAt)}
          </span>
          <h3>{item.tourName}</h3>
          <p>
            Hướng dẫn viên <strong>{item.guideName}</strong> · Khởi hành{" "}
            {dateLabel(item.departureDate)}
          </p>
          <p>Khách hàng: {item.customerName}</p>
        </div>
        <span className={"guide-feedback-status is-" + item.status}>
          {item.statusName || statusLabels[item.status]}
        </span>
      </header>
      <div className="guide-feedback-score-line">
        <strong>{item.rating.toFixed(1)} / 5</strong>
        <span aria-label={item.rating + " trên 5 sao"}>
          {"★".repeat(item.rating)}
          {"☆".repeat(5 - item.rating)}
        </span>
      </div>
      <div className="guide-feedback-dimensions">
        {dimensions.map(([key, label]) => (
          <div key={key}>
            <span>{label}</span>
            <strong>{item[key]}/5</strong>
          </div>
        ))}
      </div>
      <blockquote>{item.content}</blockquote>
      <form onSubmit={(event) => void submit(event)}>
        <label>
          Trạng thái hiển thị
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {Object.entries(statusLabels).map(([value, label]) => (
              <option
                key={value}
                value={value}
              >
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Phản hồi gửi tới khách hàng
          <textarea
            rows={3}
            maxLength={1000}
            value={response}
            onChange={(event) => setResponse(event.target.value)}
            placeholder="Có thể để trống nếu chỉ cập nhật trạng thái"
          />
        </label>
        {error && (
          <p
            className="guide-feedback-error"
            role="alert"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            className="guide-feedback-success"
            role="status"
          >
            {notice}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
        >
          {busy ? "Đang lưu..." : "Lưu xử lý"}
        </button>
      </form>
    </article>
  );
}

export default function GuideFeedbackAdmin() {
  const [data, setData] = useState<FeedbackResult>({
    items: [],
    counts: {},
    summary: { total: 0, averageRating: 0, lowRating: 0 },
    total: 0,
    page: 1,
    pageSize: 30
  });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [rating, setRating] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), status, rating });
    if (appliedKeyword) params.set("keyword", appliedKeyword);
    const result = await api<FeedbackResult>(
      "/admin/guide-feedback?" + params.toString()
    );
    setData(
      result.data || {
        items: [],
        counts: {},
        summary: { total: 0, averageRating: 0, lowRating: 0 },
        total: 0,
        page,
        pageSize: 30
      }
    );
  }, [page, status, rating, appliedKeyword]);

  useEffect(() => {
    setLoading(true);
    setError("");
    void load()
      .catch((reason) =>
        setError(
          reason instanceof Error ? reason.message : "Không tải được đánh giá."
        )
      )
      .finally(() => setLoading(false));
  }, [load]);

  const update = async (
    item: FeedbackItem,
    nextStatus: string,
    adminResponse: string
  ) => {
    setNotice("");
    const result = await api<{ status: string }>(
      "/admin/guide-feedback/" + item.id,
      {
        method: "PATCH",
        body: JSON.stringify({
          status: nextStatus,
          adminResponse,
          version: item.version
        })
      }
    );
    await load();
    setNotice(
      "Đã cập nhật " +
        item.guideName +
        " · " +
        (result.data?.status || nextStatus) +
        "."
    );
  };

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  return (
    <section className="panel workflow-panel guide-feedback-admin">
      <header>
        <span className="receivables-eyebrow">CHẤT LƯỢNG DỊCH VỤ</span>
        <h2>Đánh giá hướng dẫn viên</h2>
        <p>
          Phản hồi chỉ được gửi từ đơn đã hoàn thành, thanh toán đủ và có phân
          công hướng dẫn viên hợp lệ.
        </p>
      </header>
      <div className="guide-feedback-admin-summary">
        <div>
          <strong>{data.summary.total || 0}</strong>
          <span>Đánh giá phù hợp</span>
        </div>
        <div>
          <strong>{Number(data.summary.averageRating || 0).toFixed(2)}</strong>
          <span>Điểm trung bình / 5</span>
        </div>
        <div>
          <strong>{data.summary.lowRating || 0}</strong>
          <span>Đánh giá 1–2 sao</span>
        </div>
      </div>
      <section className="guide-performance-section">
        <div>
          <h3>Hiệu quả theo hướng dẫn viên</h3>
          <p>
            Đơn đã thanh toán được ghép với phân công theo chuyến; sự cố tính
            trên các chuyến được giao.
          </p>
        </div>
        <div className="table-scroll-hint">
          Vuốt ngang để xem đầy đủ chỉ số.
        </div>
        <div className="table-1 guide-performance-table">
          <table>
            <thead>
              <tr>
                <th>Hướng dẫn viên</th>
                <th>Chuyến</th>
                <th>Khách phục vụ</th>
                <th>Điểm riêng</th>
                <th>Khiếu nại</th>
                <th>Sự cố đã xử lý</th>
                <th>Hoàn thành</th>
              </tr>
            </thead>
            <tbody>
              {(data.guidePerformance || []).map((guide) => (
                <tr key={guide.guidePartnerId}>
                  <td className="cell-primary">{guide.guideName}</td>
                  <td>{guide.trips.toLocaleString("vi-VN")}</td>
                  <td>{guide.passengersServed.toLocaleString("vi-VN")}</td>
                  <td>
                    {guide.feedbackCount
                      ? `${guide.averageRating.toFixed(2)} / 5 · ${guide.feedbackCount}`
                      : "Chưa có"}
                  </td>
                  <td>{guide.complaintCount.toLocaleString("vi-VN")}</td>
                  <td>
                    {guide.resolvedIncidentCount.toLocaleString("vi-VN")} /{" "}
                    {guide.incidentCount.toLocaleString("vi-VN")}
                  </td>
                  <td>{guide.completionRate.toLocaleString("vi-VN")} %</td>
                </tr>
              ))}
              {!data.guidePerformance?.length && (
                <tr>
                  <td colSpan={7}>Chưa có phân công hướng dẫn viên.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <div className="guide-feedback-admin-filters">
        <label>
          Tìm kiếm
          <input
            value={keyword}
            maxLength={100}
            placeholder="Tour, hướng dẫn viên, khách hoặc nhận xét"
            onChange={(event) => setKeyword(event.target.value)}
          />
        </label>
        <label>
          Điểm
          <select
            value={rating}
            onChange={(event) => {
              setRating(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">Tất cả</option>
            <option value="low">1–2 sao</option>
            {[5, 4, 3, 2, 1].map((value) => (
              <option
                key={value}
                value={value}
              >
                {value} sao
              </option>
            ))}
          </select>
        </label>
        <label>
          Trạng thái
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">Tất cả</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option
                key={value}
                value={value}
              >
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => {
            setAppliedKeyword(keyword.trim());
            setPage(1);
          }}
        >
          Tìm kiếm
        </button>
      </div>
      {error && (
        <p
          className="guide-feedback-error"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="guide-feedback-success"
          role="status"
        >
          {notice}
        </p>
      )}
      {loading ? (
        <p role="status">Đang tải đánh giá...</p>
      ) : data.items.length === 0 ? (
        <p className="customer-account-empty">
          Chưa có đánh giá phù hợp với bộ lọc.
        </p>
      ) : (
        <div className="guide-feedback-admin-list">
          {data.items.map((item) => (
            <ReviewCard
              key={item.id}
              item={item}
              onSave={(nextStatus, response) =>
                update(item, nextStatus, response)
              }
            />
          ))}
        </div>
      )}
      <footer className="complaint-pagination">
        <span>
          {data.total} đánh giá · Trang {page} / {pages}
        </span>
        <div>
          <button
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => current - 1)}
          >
            Trang trước
          </button>
          <button
            disabled={page >= pages || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            Trang sau
          </button>
        </div>
      </footer>
    </section>
  );
}
