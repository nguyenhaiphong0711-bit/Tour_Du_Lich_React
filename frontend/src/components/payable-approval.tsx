"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";

type Status = "pending" | "approved" | "rejected" | "all";
type RequestRow = {
  id: string;
  payableId: string;
  payableReference: string;
  partnerName: string;
  tourName: string;
  sourceExpenseTitle: string;
  payableAmount: number;
  paid: number;
  balance: number;
  dueAt: string;
  reference: string;
  amount: number;
  note: string;
  status: Exclude<Status, "all">;
  requestedBy: string;
  requestedAt: string;
  decidedBy: string;
  decidedAt: string | null;
  decisionNote: string;
};
type Data = {
  status?: Status;
  requests?: RequestRow[];
  counts?: { pending: number; approved: number; rejected: number };
};

const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(value || 0);
const dateTime = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh"
      })
    : "—";

export default function PayableApproval({ initial }: { initial: Data }) {
  const [status, setStatus] = useState<Status>(initial.status || "pending");
  const [requests, setRequests] = useState<RequestRow[]>(
    initial.requests || []
  );
  const [counts, setCounts] = useState(
    initial.counts || { pending: 0, approved: 0, rejected: 0 }
  );
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async (nextStatus: Status) => {
    const result = await api<Data>(
      "/admin/payable-approval/list?status=" + nextStatus
    );
    setRequests(result.data?.requests || []);
    setCounts(result.data?.counts || { pending: 0, approved: 0, rejected: 0 });
  }, []);

  useEffect(() => {
    void load(status).catch((loadError) =>
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không tải được đề nghị chi."
      )
    );
  }, [load, status]);

  const decide = async (item: RequestRow, action: "approve" | "reject") => {
    const note = notes[item.id] || "";
    if (action === "reject" && note.trim().length < 3) {
      setError("Nhập lý do từ chối tối thiểu 3 ký tự.");
      return;
    }

    setBusyId(item.id);
    setError("");
    setMessage("");
    try {
      await api(
        "/admin/payable-approval/" +
          item.payableId +
          "/requests/" +
          item.id +
          "/" +
          action,
        {
          method: "POST",
          body: JSON.stringify({ note: note.trim() })
        }
      );
      setMessage(
        action === "approve"
          ? "Đã duyệt và ghi nhận khoản chi vào sổ."
          : "Đã từ chối đề nghị chi."
      );
      await load(status);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Không cập nhật được đề nghị chi."
      );
    } finally {
      setBusyId("");
    }
  };

  return (
    <section className="panel workflow-panel payable-approval-panel">
      <div className="receivables-heading">
        <div>
          <span className="receivables-eyebrow">KIỂM SOÁT CHI PHÍ</span>
          <h2>Duyệt khoản chi nhà cung cấp</h2>
          <p>
            Chỉ khoản được duyệt mới được ghi vào sổ đã chi. Hệ thống không
            chuyển tiền ngân hàng.
          </p>
        </div>
        <label>
          Trạng thái
          <select
            aria-label="Lọc đề nghị chi"
            value={status}
            onChange={(event) => setStatus(event.target.value as Status)}
          >
            <option value="pending">Chờ duyệt ({counts.pending})</option>
            <option value="approved">Đã duyệt ({counts.approved})</option>
            <option value="rejected">Đã từ chối ({counts.rejected})</option>
            <option value="all">Tất cả</option>
          </select>
        </label>
      </div>

      {message && (
        <p
          className="success"
          role="status"
        >
          {message}
        </p>
      )}
      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}

      <div className="payable-approval-list">
        {!requests.length ? (
          <p className="receivables-empty">Không có đề nghị chi phù hợp.</p>
        ) : (
          requests.map((item) => (
            <article
              className="payable-approval-card"
              key={item.id}
            >
              <div className="payable-approval-heading">
                <div>
                  <strong>{item.reference}</strong>
                  <span>
                    {item.partnerName} · {item.tourName}
                  </span>
                  <small>Công nợ: {item.payableReference}</small>
                </div>
                <span
                  className={"partner-payable-request-status is-" + item.status}
                >
                  {item.status === "approved"
                    ? "Đã duyệt"
                    : item.status === "rejected"
                      ? "Đã từ chối"
                      : "Chờ duyệt"}
                </span>
              </div>

              {item.sourceExpenseTitle && (
                <p>Chi phí nguồn: {item.sourceExpenseTitle}</p>
              )}
              <p className="payable-approval-reason">{item.note}</p>
              <div className="payable-approval-totals">
                <span>
                  Đề nghị <strong>{money(item.amount)}</strong>
                </span>
                <span>
                  Số dư trước duyệt <strong>{money(item.balance)}</strong>
                </span>
                <span>
                  Hạn trả <strong>{dateTime(item.dueAt)}</strong>
                </span>
              </div>
              <small>
                Người đề nghị: {item.requestedBy} · {dateTime(item.requestedAt)}
              </small>

              {item.status === "pending" ? (
                <div className="payable-approval-actions">
                  <label>
                    Ghi chú quyết định
                    <textarea
                      value={notes[item.id] || ""}
                      maxLength={1000}
                      placeholder="Bắt buộc nếu từ chối"
                      onChange={(event) =>
                        setNotes({ ...notes, [item.id]: event.target.value })
                      }
                    />
                  </label>
                  <div>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void decide(item, "approve")}
                    >
                      {busyId === item.id ? "Đang lưu…" : "Duyệt và ghi sổ"}
                    </button>
                    <button
                      type="button"
                      className="button-secondary"
                      disabled={busyId === item.id}
                      onClick={() => void decide(item, "reject")}
                    >
                      Từ chối
                    </button>
                  </div>
                </div>
              ) : (
                <p className="payable-approval-decision">
                  {item.status === "approved" ? "Duyệt" : "Từ chối"} bởi{" "}
                  {item.decidedBy || "—"} · {dateTime(item.decidedAt)}
                  {item.decisionNote ? ` · ${item.decisionNote}` : ""}
                </p>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
