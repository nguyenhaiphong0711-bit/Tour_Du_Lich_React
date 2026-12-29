"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import type { PageData } from "@/types/api";

interface ReviewInvitation {
  id: string;
  orderCode: string;
  customerName: string;
  email: string;
  tourName: string;
  status: "pending" | "sending" | "sent" | "failed";
  attempts: number;
  manualRetries: number;
  lastManualRetryAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  sentAt?: string | null;
  canRetry: boolean;
  retryBlockReason: string;
}

interface ReviewInvitationPage {
  invitations: ReviewInvitation[];
  counts: {
    pending: number;
    sending: number;
    sent: number;
    failed: number;
  };
  total: number;
  page: number;
  pages: number;
}

interface InvitationReportFilters {
  startDate: string;
  endDate: string;
  tourId: string;
}

interface InvitationReportTour {
  tourId: string;
  tourName: string;
  pending: number;
  sending: number;
  sent: number;
  failed: number;
  reviews: number;
  conversionRate: number;
}

interface InvitationReport {
  period: {
    startDate: string;
    endDate: string;
    timeZone: string;
  };
  summary: Omit<InvitationReportTour, "tourId" | "tourName">;
  tours: { id: string; name: string }[];
  byTour: InvitationReportTour[];
}

const statusLabels: Record<ReviewInvitation["status"], string> = {
  pending: "Đang chờ",
  sending: "Đang gửi",
  sent: "Đã gửi",
  failed: "Thất bại"
};

const dateLabel = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(date);
};

const vietnamDate = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );
  return `${values.year}-${values.month}-${values.day}`;
};

const defaultReportFilters = (): InvitationReportFilters => {
  const today = vietnamDate();
  return {
    startDate: `${today.slice(0, 7)}-01`,
    endDate: today,
    tourId: "all"
  };
};

export default function ReviewInvitationsAdmin({
  data,
  query,
  refresh
}: {
  data: PageData;
  query: string;
  refresh: (message: string) => void;
}) {
  const router = useRouter();
  const result = data as unknown as ReviewInvitationPage;
  const params = new URLSearchParams(query);
  const [status, setStatus] = useState(params.get("status") || "all");
  const [keyword, setKeyword] = useState(params.get("keyword") || "");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [reportFilters, setReportFilters] = useState(defaultReportFilters);
  const [report, setReport] = useState<InvitationReport | null>(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState("");
  const invitations = result.invitations || [];
  const counts = result.counts || {
    pending: 0,
    sending: 0,
    sent: 0,
    failed: 0
  };

  const loadReport = useCallback(async (filters: InvitationReportFilters) => {
    const values = new URLSearchParams({
      startDate: filters.startDate,
      endDate: filters.endDate,
      tourId: filters.tourId
    });
    setReportLoading(true);
    setReportError("");
    setReport(null);
    try {
      const response = await api<InvitationReport>(
        `/admin/review/invitations/report?${values.toString()}`
      );
      if (!response.data) {
        throw new Error("Không nhận được số liệu báo cáo.");
      }
      setReport(response.data);
    } catch (loadError) {
      setReportError(
        loadError instanceof Error
          ? loadError.message
          : "Chưa tải được báo cáo mời đánh giá."
      );
    } finally {
      setReportLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(defaultReportFilters());
  }, [loadReport]);

  const navigate = (values: URLSearchParams) => {
    const search = values.toString();
    router.push(`/admin/review/invitations${search ? `?${search}` : ""}`);
  };

  const filter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new URLSearchParams();
    if (status !== "all") values.set("status", status);
    if (keyword.trim()) values.set("keyword", keyword.trim());
    navigate(values);
  };

  const applyReportFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void loadReport(reportFilters);
  };

  const changePage = (page: number) => {
    const values = new URLSearchParams(query);
    values.set("page", String(page));
    navigate(values);
  };

  const retry = async (invitation: ReviewInvitation) => {
    if (
      !window.confirm(
        `Xếp lại thư mời đánh giá ${invitation.orderCode} · ${invitation.tourName}?`
      )
    ) {
      return;
    }
    setBusyId(invitation.id);
    setError("");
    try {
      await api(`/admin/review/invitations/${invitation.id}/retry`, {
        method: "POST",
        body: "{}"
      });
      refresh("Đã xếp lại thư mời. Worker sẽ gửi sau khi kiểm tra consent.");
    } catch (retryError) {
      setError(
        retryError instanceof Error
          ? retryError.message
          : "Chưa xếp lại được thư mời."
      );
    } finally {
      setBusyId("");
    }
  };

  return (
    <section className="review-invitations-admin">
      <div className="review-invitation-section-heading">
        <h2>Tình trạng thư mời hiện tại</h2>
        <p>Số lượng job theo trạng thái đang lưu trong queue.</p>
      </div>
      <div className="review-invitation-summary">
        <article>
          <span>Đang chờ</span>
          <strong>{counts.pending}</strong>
        </article>
        <article>
          <span>Đang gửi</span>
          <strong>{counts.sending}</strong>
        </article>
        <article>
          <span>Đã gửi</span>
          <strong>{counts.sent}</strong>
        </article>
        <article className={counts.failed ? "has-failures" : ""}>
          <span>Thất bại</span>
          <strong>{counts.failed}</strong>
        </article>
      </div>

      <section className="review-invitation-report">
        <div className="review-invitation-section-heading">
          <h2>Báo cáo hiệu quả mời đánh giá</h2>
          <p>Đối chiếu thư đã gửi với review xác thực phát sinh sau khi gửi.</p>
        </div>
        <form
          className="review-invitation-report-filters"
          onSubmit={applyReportFilters}
        >
          <label>
            Từ ngày
            <input
              type="date"
              value={reportFilters.startDate}
              onChange={(event) =>
                setReportFilters((current) => ({
                  ...current,
                  startDate: event.target.value
                }))
              }
              required
            />
          </label>
          <label>
            Đến ngày
            <input
              type="date"
              value={reportFilters.endDate}
              onChange={(event) =>
                setReportFilters((current) => ({
                  ...current,
                  endDate: event.target.value
                }))
              }
              required
            />
          </label>
          <label>
            Tour
            <select
              value={reportFilters.tourId}
              onChange={(event) =>
                setReportFilters((current) => ({
                  ...current,
                  tourId: event.target.value
                }))
              }
            >
              <option value="all">Tất cả tour</option>
              {(report?.tours || []).map((tour) => (
                <option
                  key={tour.id}
                  value={tour.id}
                >
                  {tour.name}
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn btn-primary"
            type="submit"
            disabled={reportLoading}
          >
            {reportLoading ? "Đang tổng hợp…" : "Xem báo cáo"}
          </button>
        </form>

        {reportError && (
          <p
            className="error"
            role="alert"
          >
            {reportError}
          </p>
        )}
        {reportLoading && !report ? (
          <p
            className="review-invitation-report-loading"
            role="status"
          >
            Đang tổng hợp số liệu…
          </p>
        ) : report ? (
          <>
            <div className="review-invitation-report-summary">
              <article>
                <span>Đã gửi</span>
                <strong>{report.summary.sent}</strong>
              </article>
              <article>
                <span>Review xác thực</span>
                <strong>{report.summary.reviews}</strong>
              </article>
              <article className="conversion-rate">
                <span>Tỷ lệ review trên thư đã gửi</span>
                <strong>{report.summary.conversionRate.toFixed(1)}%</strong>
              </article>
              <article>
                <span>Đang chờ</span>
                <strong>{report.summary.pending}</strong>
              </article>
              <article>
                <span>Đang gửi</span>
                <strong>{report.summary.sending}</strong>
              </article>
              <article className={report.summary.failed ? "has-failures" : ""}>
                <span>Thất bại</span>
                <strong>{report.summary.failed}</strong>
              </article>
            </div>
            <p className="review-invitation-report-note">
              Kỳ {report.period.startDate} – {report.period.endDate} · Múi giờ
              Việt Nam. “Đã gửi” nghĩa là dịch vụ email chấp nhận gửi, không xác
              nhận khách đã nhận hoặc mở thư.
            </p>
            {!report.byTour.length ? (
              <div className="review-invitation-empty">
                Chưa có thư mời trong kỳ báo cáo này.
              </div>
            ) : (
              <div className="review-invitation-table-wrap">
                <table className="review-invitation-report-table">
                  <thead>
                    <tr>
                      <th>Tour</th>
                      <th>Đã gửi</th>
                      <th>Review</th>
                      <th>Tỷ lệ</th>
                      <th>Đang chờ</th>
                      <th>Đang gửi</th>
                      <th>Thất bại</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byTour.map((tour) => (
                      <tr key={tour.tourId}>
                        <td>{tour.tourName}</td>
                        <td>{tour.sent}</td>
                        <td>{tour.reviews}</td>
                        <td>{tour.conversionRate.toFixed(1)}%</td>
                        <td>{tour.pending}</td>
                        <td>{tour.sending}</td>
                        <td>{tour.failed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : null}
      </section>

      <form
        className="review-invitation-filters"
        onSubmit={filter}
      >
        <label>
          Trạng thái thư
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="pending">Đang chờ</option>
            <option value="sending">Đang gửi</option>
            <option value="sent">Đã gửi</option>
            <option value="failed">Thất bại</option>
          </select>
        </label>
        <label className="review-invitation-search">
          Tìm thư mời
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="Mã đơn, tour hoặc email khách"
            maxLength={100}
          />
        </label>
        <button
          className="btn btn-primary"
          type="submit"
        >
          Lọc danh sách
        </button>
        <button
          className="btn btn-outline"
          type="button"
          onClick={() => {
            setStatus("all");
            setKeyword("");
            navigate(new URLSearchParams());
          }}
        >
          Xóa bộ lọc
        </button>
      </form>

      <p className="review-invitation-note">
        {result.total || 0} thư mời theo từng đơn và tour. Việc xếp lại chỉ áp
        dụng cho thư thất bại còn đủ điều kiện; worker vẫn kiểm tra consent
        trước khi gửi.
      </p>

      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}

      {!invitations.length ? (
        <div className="review-invitation-empty">
          Chưa có thư mời phù hợp với bộ lọc.
        </div>
      ) : (
        <div className="review-invitation-table-wrap">
          <table className="review-invitation-table">
            <thead>
              <tr>
                <th>Đơn và khách</th>
                <th>Tour</th>
                <th>Trạng thái</th>
                <th>Thời điểm</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {invitations.map((invitation) => (
                <tr key={invitation.id}>
                  <td>
                    <strong>{invitation.orderCode}</strong>
                    <span>{invitation.customerName}</span>
                    <small>{invitation.email}</small>
                  </td>
                  <td>{invitation.tourName}</td>
                  <td>
                    <span
                      className={`review-invitation-status status-${invitation.status}`}
                    >
                      {statusLabels[invitation.status]}
                    </span>
                    <small>
                      {invitation.attempts} lần thử · {invitation.manualRetries}{" "}
                      lần xếp lại
                    </small>
                  </td>
                  <td>
                    {invitation.sentAt ? (
                      <>
                        <span>Đã gửi: {dateLabel(invitation.sentAt)}</span>
                        {invitation.lastManualRetryAt && (
                          <small>
                            Xếp lại: {dateLabel(invitation.lastManualRetryAt)}
                          </small>
                        )}
                      </>
                    ) : (
                      <>
                        <span>Cập nhật: {dateLabel(invitation.updatedAt)}</span>
                        <small>Tạo: {dateLabel(invitation.createdAt)}</small>
                      </>
                    )}
                  </td>
                  <td>
                    {invitation.canRetry ? (
                      <button
                        className="btn btn-outline"
                        type="button"
                        disabled={busyId === invitation.id}
                        onClick={() => void retry(invitation)}
                      >
                        {busyId === invitation.id ? "Đang xếp lại…" : "Gửi lại"}
                      </button>
                    ) : invitation.status === "failed" ? (
                      <small className="review-invitation-blocked">
                        {invitation.retryBlockReason ||
                          "Chưa đủ điều kiện gửi lại."}
                      </small>
                    ) : (
                      <span className="review-invitation-no-action">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(result.pages || 1) > 1 && (
        <nav
          className="review-invitation-pagination"
          aria-label="Phân trang thư mời"
        >
          <button
            className="btn btn-outline"
            type="button"
            disabled={(result.page || 1) <= 1}
            onClick={() => changePage((result.page || 1) - 1)}
          >
            Trang trước
          </button>
          <span>
            Trang {result.page} / {result.pages}
          </span>
          <button
            className="btn btn-outline"
            type="button"
            disabled={(result.page || 1) >= (result.pages || 1)}
            onClick={() => changePage((result.page || 1) + 1)}
          >
            Trang sau
          </button>
        </nav>
      )}
    </section>
  );
}
