"use client";

import { useState, type FormEvent } from "react";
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
  const invitations = result.invitations || [];
  const counts = result.counts || {
    pending: 0,
    sending: 0,
    sent: 0,
    failed: 0
  };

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
