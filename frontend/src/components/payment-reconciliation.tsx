"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";

type Payment = {
  id: string;
  reference: string;
  provider: string;
  providerTransaction: string;
  amount: number;
  status: string;
  paidAt?: string | null;
  createdAt: string;
};
type Reconciliation = {
  id: string;
  orderId: string;
  code: string;
  fullName: string;
  phone: string;
  total: number;
  paidAmount: number;
  paymentStatus: string;
  paymentMethod: string;
  orderStatus: string;
  reviewReason: string;
  paidAttempt: string;
  paidAt?: string | null;
  updatedAt: string;
  resolvedAt?: string | null;
  resolvedBy: string;
  resolution: string;
  resolutionNote: string;
  payments: Payment[];
  refund: {
    amount: number;
    status: string;
    reference: string;
    completedAt?: string | null;
  } | null;
};
type PaymentDocument = {
  id: string;
  reference: string;
  provider: string;
  providerTransaction: string;
  amount: number;
  status: string;
  paidAt?: string | null;
  createdAt: string;
  orderId: string;
  orderCode: string;
  fullName: string;
  phone: string;
  orderTotal: number;
  refund: {
    amount: number;
    status: string;
    reference: string;
    completedAt?: string | null;
  } | null;
};
type Result = {
  items: Reconciliation[];
  documents?: PaymentDocument[];
  page: number;
  pageCount: number;
  total: number;
  openCount: number;
  openAmount: number;
};

const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(value || 0);
const dateTime = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Ho_Chi_Minh"
      }).format(new Date(value))
    : "Chưa ghi nhận";
const providerName: Record<string, string> = {
  vnpay: "VNPay",
  zalopay: "ZaloPay",
  manual: "Tiền mặt / chuyển khoản"
};
const paymentState: Record<string, string> = {
  pending: "Đang chờ",
  paid: "Đã thanh toán",
  failed: "Thất bại"
};

export default function PaymentReconciliation({
  canViewOrders
}: {
  canViewOrders: boolean;
}) {
  const [status, setStatus] = useState<"open" | "resolved" | "documents">(
    "open"
  );
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState("");
  const [expandedId, setExpandedId] = useState("");
  const [resolution, setResolution] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(queryInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  const load = useCallback(
    async (signal: AbortSignal) => {
      const params = new URLSearchParams({
        status,
        page: String(page),
        q: query,
        paymentStatus,
        from: fromDate,
        to: toDate
      });
      const result = await api<Result>(
        "/admin/reconciliation/list?" + params.toString(),
        { signal }
      );
      setData(result.data || null);
    },
    [fromDate, page, paymentStatus, query, status, toDate]
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void load(controller.signal)
      .catch((loadError) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Không tải được danh sách đối soát."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [load]);

  const resolve = async (
    event: FormEvent<HTMLFormElement>,
    item: Reconciliation
  ) => {
    event.preventDefault();
    const selected = resolution[item.id] || "";
    const note = (notes[item.id] || "").trim();
    if (!selected || note.length < 10 || workingId) return;
    setWorkingId(item.id);
    setError("");
    setNotice("");
    try {
      const result = await api(`/admin/reconciliation/${item.id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ resolution: selected, note })
      });
      setNotice(result.message || "Đã lưu kết quả đối soát.");
      setExpandedId("");
      await load(new AbortController().signal);
    } catch (resolveError) {
      setError(
        resolveError instanceof Error
          ? resolveError.message
          : "Chưa lưu được kết quả đối soát."
      );
    } finally {
      setWorkingId("");
    }
  };

  const current = data || {
    items: [],
    page: 1,
    pageCount: 1,
    total: 0,
    openCount: 0,
    openAmount: 0
  };
  return (
    <section className="panel payment-reconciliation">
      <div className="row between">
        <h2>Đối soát thanh toán</h2>
        <Link
          className="btn btn-primary"
          href="/admin/departure-settlement/list"
        >
          Quyết toán chuyến tour
        </Link>
      </div>
      <div className="payment-reconciliation-summary">
        <article>
          <span>Khoản đang chờ đối soát</span>
          <strong>{current.openCount}</strong>
          <small>Đơn cần kế toán kiểm tra</small>
        </article>
        <article>
          <span>Tổng tiền đã ghi nhận</span>
          <strong>{money(current.openAmount)}</strong>
          <small>Giá trị thanh toán thuộc các đơn đang mở</small>
        </article>
      </div>

      <div className="payment-reconciliation-toolbar">
        <div
          className="payment-reconciliation-tabs"
          role="tablist"
          aria-label="Trạng thái đối soát"
        >
          <button
            type="button"
            role="tab"
            aria-selected={status === "open"}
            onClick={() => {
              setStatus("open");
              setPage(1);
            }}
          >
            Cần xử lý
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={status === "resolved"}
            onClick={() => {
              setStatus("resolved");
              setPage(1);
            }}
          >
            Đã đối soát
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={status === "documents"}
            onClick={() => {
              setStatus("documents");
              setPage(1);
            }}
          >
            Chứng từ thanh toán
          </button>
        </div>
        <label>
          {status === "documents"
            ? "Tìm mã đơn, mã giao dịch hoặc khách hàng"
            : "Tìm mã đơn, khách hàng hoặc điện thoại"}
          <input
            type="search"
            value={queryInput}
            placeholder="Nhập từ khóa để tìm"
            onChange={(event) => setQueryInput(event.target.value)}
          />
        </label>
        {status === "documents" && (
          <>
            <label>
              Trạng thái giao dịch
              <select
                value={paymentStatus}
                onChange={(event) => {
                  setPaymentStatus(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Tất cả</option>
                <option value="paid">Đã thanh toán</option>
                <option value="pending">Đang chờ</option>
                <option value="failed">Thất bại</option>
              </select>
            </label>
            <label>
              Từ ngày
              <input
                type="date"
                value={fromDate}
                onChange={(event) => {
                  setFromDate(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label>
              Đến ngày
              <input
                type="date"
                value={toDate}
                onChange={(event) => {
                  setToDate(event.target.value);
                  setPage(1);
                }}
              />
            </label>
          </>
        )}
      </div>

      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="success"
          role="status"
        >
          {notice}
        </p>
      )}
      <div
        className="payment-reconciliation-results"
        aria-busy={loading}
      >
        {loading ? (
          <p role="status">Đang tải giao dịch…</p>
        ) : status === "documents" ? (
          !current.documents?.length ? (
            <div className="payment-reconciliation-empty">
              <strong>Không tìm thấy chứng từ thanh toán</strong>
              <p>
                Điều chỉnh từ khóa, ngày hoặc trạng thái để tra cứu giao dịch.
              </p>
            </div>
          ) : (
            <div className="payment-reconciliation-table-wrap payment-documents-table">
              <table>
                <thead>
                  <tr>
                    <th>Mã giao dịch / mã đơn</th>
                    <th>Khách hàng</th>
                    <th>Phương thức</th>
                    <th>Số tiền</th>
                    <th>Trạng thái</th>
                    <th>Ngày giao dịch</th>
                    <th>Chứng từ</th>
                  </tr>
                </thead>
                <tbody>
                  {current.documents.map((document) => (
                    <tr key={document.id}>
                      <td>
                        <strong>{document.reference}</strong>
                        {document.providerTransaction && (
                          <small>{document.providerTransaction}</small>
                        )}
                        <small>Đơn {document.orderCode}</small>
                      </td>
                      <td>
                        <strong>{document.fullName}</strong>
                        <small>{document.phone}</small>
                      </td>
                      <td>
                        {providerName[document.provider] || document.provider}
                      </td>
                      <td>
                        <strong>{money(document.amount)}</strong>
                        <small>Giá trị đơn {money(document.orderTotal)}</small>
                      </td>
                      <td>
                        <span
                          className={`payment-reconciliation-status${document.status === "paid" ? " is-resolved" : ""}`}
                        >
                          {paymentState[document.status] || document.status}
                        </span>
                        {document.refund && (
                          <small>
                            Hoàn tiền: {document.refund.status} ·{" "}
                            {money(document.refund.amount)}
                          </small>
                        )}
                      </td>
                      <td>{dateTime(document.paidAt || document.createdAt)}</td>
                      <td>
                        {document.status === "paid" ? (
                          <a
                            className="btn btn-outline"
                            href={`/api/v1/admin/reconciliation/payments/${document.id}/receipt.pdf`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Tải biên nhận PDF
                          </a>
                        ) : (
                          <span className="muted">Chưa có biên nhận</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : !current.items.length ? (
          <div className="payment-reconciliation-empty">
            <strong>
              {status === "open"
                ? "Không có khoản nào cần đối soát"
                : "Chưa có khoản đối soát đã hoàn tất"}
            </strong>
            <p>
              {status === "open"
                ? "Các đơn phát sinh thanh toán bất thường sẽ xuất hiện tại đây."
                : "Kết quả xử lý đã lưu sẽ được tra cứu tại đây."}
            </p>
          </div>
        ) : (
          current.items.map((item) => {
            const expanded = expandedId === item.id;
            const needsCompletedRefund =
              resolution[item.id] === "refund-completed" &&
              item.refund?.status !== "completed";
            const canSubmitResolution =
              Boolean(resolution[item.id]) &&
              (notes[item.id] || "").trim().length >= 10 &&
              !needsCompletedRefund;

            return (
              <article
                className="payment-reconciliation-card"
                key={item.id}
              >
                <div className="payment-reconciliation-card-main">
                  <div className="payment-reconciliation-card-title">
                    <div>
                      <span className="payment-reconciliation-eyebrow">
                        ĐƠN {item.code}
                      </span>
                      <h2>{item.fullName}</h2>
                      <p>
                        {item.phone} ·{" "}
                        {item.orderStatus === "cancel"
                          ? "Đơn đã hủy"
                          : "Đơn đang hoạt động"}
                      </p>
                    </div>
                    <span
                      className={`payment-reconciliation-status${status === "resolved" ? " is-resolved" : ""}`}
                    >
                      {status === "resolved"
                        ? "Đã đối soát"
                        : item.orderStatus === "cancel"
                          ? "Đơn hủy có tiền đã thu"
                          : "Giao dịch cần kiểm tra"}
                    </span>
                  </div>
                  <div className="payment-reconciliation-metrics">
                    <div>
                      <span>Giá trị đơn</span>
                      <strong>{money(item.total)}</strong>
                    </div>
                    <div>
                      <span>Đã ghi nhận</span>
                      <strong>{money(item.paidAmount)}</strong>
                    </div>
                    <div>
                      <span>Phương thức</span>
                      <strong>
                        {providerName[item.paymentMethod] ||
                          item.paymentMethod ||
                          "Chưa rõ"}
                      </strong>
                    </div>
                    <div>
                      <span>Cập nhật gần nhất</span>
                      <strong>{dateTime(item.updatedAt)}</strong>
                    </div>
                  </div>
                  <div className="payment-reconciliation-actions">
                    {canViewOrders && (
                      <Link
                        className="btn btn-outline"
                        href={`/admin/order/edit/${item.orderId}`}
                      >
                        Mở đơn hàng
                      </Link>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline"
                      aria-expanded={expanded}
                      onClick={() => setExpandedId(expanded ? "" : item.id)}
                    >
                      {expanded ? "Thu gọn chi tiết" : "Xem giao dịch và xử lý"}
                    </button>
                  </div>
                </div>
                <p className="payment-reconciliation-reason">
                  <strong>Lý do cần kiểm tra:</strong> {item.reviewReason}
                </p>

                {expanded && (
                  <div className="payment-reconciliation-detail">
                    <div className="payment-reconciliation-detail-heading">
                      <div>
                        <h3>Lịch sử giao dịch</h3>
                        <p>
                          Mã thanh toán gần nhất:{" "}
                          {item.paidAttempt || "Chưa có"}
                        </p>
                      </div>
                      <div>{item.payments.length} giao dịch</div>
                    </div>
                    {item.payments.length ? (
                      <div className="payment-reconciliation-table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Mã giao dịch</th>
                              <th>Cổng</th>
                              <th>Số tiền</th>
                              <th>Trạng thái</th>
                              <th>Thời điểm</th>
                            </tr>
                          </thead>
                          <tbody>
                            {item.payments.map((payment) => (
                              <tr key={payment.id}>
                                <td>
                                  <strong>{payment.reference}</strong>
                                  {payment.providerTransaction && (
                                    <small>{payment.providerTransaction}</small>
                                  )}
                                </td>
                                <td>
                                  {providerName[payment.provider] ||
                                    payment.provider}
                                </td>
                                <td>{money(payment.amount)}</td>
                                <td>
                                  {paymentState[payment.status] ||
                                    payment.status}
                                </td>
                                <td>
                                  {dateTime(
                                    payment.paidAt || payment.createdAt
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="muted">
                        Không tìm thấy bản ghi giao dịch riêng; cần kiểm tra
                        lịch sử đơn và chứng từ ngoài hệ thống.
                      </p>
                    )}
                    {item.refund && (
                      <p className="payment-reconciliation-refund">
                        Hồ sơ hoàn tiền: {money(item.refund.amount)} ·{" "}
                        {item.refund.status}
                        {item.refund.reference
                          ? ` · Mã ${item.refund.reference}`
                          : ""}
                      </p>
                    )}
                    {status === "open" ? (
                      <form
                        className="payment-reconciliation-form"
                        onSubmit={(event) => void resolve(event, item)}
                      >
                        <label>
                          Kết quả xử lý
                          <select
                            value={resolution[item.id] || ""}
                            onChange={(event) =>
                              setResolution((currentValue) => ({
                                ...currentValue,
                                [item.id]: event.target.value
                              }))
                            }
                          >
                            <option value="">Chọn kết quả</option>
                            <option value="refund-completed">
                              Đã hoàn tiền qua hồ sơ hệ thống
                            </option>
                            <option value="no-refund-required">
                              Đã kiểm tra, không cần hoàn/điều chỉnh
                            </option>
                          </select>
                        </label>
                        <label>
                          Ghi chú đối soát
                          <textarea
                            minLength={10}
                            maxLength={1000}
                            rows={3}
                            value={notes[item.id] || ""}
                            placeholder="Ghi rõ căn cứ xử lý hoặc chứng từ đã kiểm tra"
                            onChange={(event) =>
                              setNotes((currentValue) => ({
                                ...currentValue,
                                [item.id]: event.target.value
                              }))
                            }
                          />
                        </label>
                        {needsCompletedRefund && (
                          <p className="error">
                            Hãy hoàn tất hồ sơ hoàn tiền trong mục Vận hành
                            trước khi xác nhận kết quả này.
                          </p>
                        )}
                        <button
                          className="btn btn-primary"
                          type="submit"
                          disabled={
                            workingId === item.id || !canSubmitResolution
                          }
                        >
                          {workingId === item.id
                            ? "Đang lưu…"
                            : "Lưu kết quả đối soát"}
                        </button>
                      </form>
                    ) : (
                      <div className="payment-reconciliation-resolution">
                        <strong>
                          {item.resolution === "refund-completed"
                            ? "Đã hoàn tiền"
                            : "Không cần hoàn/điều chỉnh"}
                        </strong>
                        <p>{item.resolutionNote}</p>
                        <small>
                          {item.resolvedBy || "Kế toán"} ·{" "}
                          {dateTime(item.resolvedAt)}
                        </small>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
      {!loading && current.total > 0 && (
        <div className="payment-reconciliation-pagination">
          <span>
            {current.total} khoản · Trang {current.page} / {current.pageCount}
          </span>
          <div>
            <button
              type="button"
              className="btn btn-outline"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Trước
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={page >= current.pageCount}
              onClick={() =>
                setPage((value) => Math.min(current.pageCount, value + 1))
              }
            >
              Sau
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
