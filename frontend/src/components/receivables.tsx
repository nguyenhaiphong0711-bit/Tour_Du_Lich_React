"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";

type PaymentRecord = {
  id: string;
  provider: "vnpay" | "zalopay" | "manual";
  reference: string;
  providerTransaction?: string;
  amount: number;
  status: "paid" | "pending" | "failed";
  createdAt: string;
  paidAt?: string | null;
};

type Receivable = {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  total: number;
  paidAmount?: number;
  balance: number;
  balanceDueAt?: string;
  paymentPlan?: string;
  paymentMethod?: string;
  payments: PaymentRecord[];
};

type Summary = {
  count: number;
  balance: number;
  overdueCount: number;
  overdueBalance: number;
  dueSoonCount: number;
  dueSoonBalance: number;
  unpaidCount: number;
  partialCount: number;
};

type Result = Summary & {
  items: Receivable[];
  filteredCount: number;
  page: number;
  pageSize: number;
};

type Filter = "all" | "overdue" | "due-soon" | "unpaid" | "partial";

const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(value || 0);

const date = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "Chưa đặt hạn";

const providerName = (provider: PaymentRecord["provider"]) => {
  if (provider === "manual") return "Tiền mặt / chuyển khoản";
  if (provider === "vnpay") return "VNPay";
  return "ZaloPay";
};

const emptySummary: Summary = {
  count: 0,
  balance: 0,
  overdueCount: 0,
  overdueBalance: 0,
  dueSoonCount: 0,
  dueSoonBalance: 0,
  unpaidCount: 0,
  partialCount: 0
};

export default function Receivables() {
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<Result | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const load = useCallback(
    async (signal: AbortSignal) => {
      const params = new URLSearchParams({
        filter,
        page: String(page),
        q: search
      });
      const result = await api<Result>(
        "/admin/business/receivables?" + params.toString(),
        { signal }
      );
      setData(result.data || null);
    },
    [filter, page, search]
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
              : "Không tải được công nợ khách hàng."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [load]);

  const exportReport = async () => {
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
      const params = new URLSearchParams({ filter, q: searchInput.trim() });
      const response = await fetch(
        base + "/admin/business/receivables/export?" + params.toString(),
        { credentials: "include", cache: "no-store" }
      );
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.message || "Không xuất được báo cáo đối soát.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "bao-cao-cong-no-khach-hang.xlsx";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Đã tải báo cáo Excel theo bộ lọc đang chọn.");
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Không xuất được báo cáo đối soát."
      );
    } finally {
      setExporting(false);
    }
  };

  const summary = data || emptySummary;
  const pageCount = Math.max(
    1,
    Math.ceil((data?.filteredCount || 0) / (data?.pageSize || 30))
  );

  return (
    <section className="panel workflow-panel receivables-panel">
      <div className="receivables-heading">
        <div>
          <span className="receivables-eyebrow">THEO DÕI THU TIỀN</span>
          <h2>Công nợ khách hàng</h2>
          <p>
            Đối chiếu khoản đã thu, số dư còn lại và hạn thanh toán của từng
            đơn.
          </p>
        </div>
        <button
          type="button"
          className="receivables-export"
          disabled={exporting}
          onClick={() => void exportReport()}
        >
          {exporting ? "Đang xuất..." : "Tải báo cáo Excel"}
        </button>
      </div>

      <div
        className="receivables-summary"
        aria-label="Tổng hợp công nợ"
      >
        <article className="receivables-summary-card">
          <span>Tổng còn phải thu · toàn bộ</span>
          <strong>{money(summary.balance)}</strong>
          <small>{summary.count} đơn; bộ lọc chỉ áp dụng cho danh sách</small>
        </article>
        <article className="receivables-summary-card is-overdue">
          <span>Đã quá hạn</span>
          <strong>{money(summary.overdueBalance)}</strong>
          <small>{summary.overdueCount} đơn quá hạn</small>
        </article>
        <article className="receivables-summary-card is-due-soon">
          <span>Sắp đến hạn trong 7 ngày</span>
          <strong>{money(summary.dueSoonBalance)}</strong>
          <small>{summary.dueSoonCount} đơn sắp đến hạn</small>
        </article>
      </div>

      <div className="receivables-toolbar">
        <label className="receivables-search">
          Tìm đơn hoặc khách hàng
          <input
            type="search"
            value={searchInput}
            placeholder="Mã đơn, tên hoặc số điện thoại"
            onChange={(event) => {
              setSearchInput(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Tình trạng công nợ
          <select
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value as Filter);
              setPage(1);
            }}
          >
            <option value="all">Tất cả khoản còn thu</option>
            <option value="overdue">Quá hạn</option>
            <option value="due-soon">Sắp đến hạn trong 7 ngày</option>
            <option value="unpaid">Chưa thu khoản nào</option>
            <option value="partial">Đã thu một phần</option>
          </select>
        </label>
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
        className="receivables-table-wrap"
        aria-busy={loading}
      >
        <table className="receivables-table">
          <thead>
            <tr>
              <th>Đơn / khách hàng</th>
              <th>Giá trị đơn</th>
              <th>Đã thu</th>
              <th>Còn phải thu</th>
              <th>Hạn thanh toán</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {!data?.items.length && !loading ? (
              <tr>
                <td
                  colSpan={6}
                  className="receivables-empty"
                >
                  Không có khoản công nợ phù hợp bộ lọc.
                </td>
              </tr>
            ) : (
              data?.items.map((item) => {
                const overdue =
                  !!item.balanceDueAt &&
                  new Date(item.balanceDueAt).getTime() < Date.now();
                const dueDate = item.balanceDueAt
                  ? new Date(item.balanceDueAt).toLocaleDateString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh"
                    })
                  : "Chưa đặt hạn";
                const isExpanded = expanded === item.id;
                return (
                  <Fragment key={item.id}>
                    <tr>
                      <td>
                        <Link
                          className="receivables-order-code"
                          href={"/admin/order/edit/" + item.id}
                        >
                          {item.code}
                        </Link>
                        <span className="receivables-customer-name">
                          {item.fullName}
                        </span>
                        <small>{item.phone}</small>
                      </td>
                      <td>{money(item.total)}</td>
                      <td>{money(item.paidAmount || 0)}</td>
                      <td className="receivables-balance">
                        {money(item.balance)}
                      </td>
                      <td>
                        <span
                          className={
                            "receivables-due" + (overdue ? " is-overdue" : "")
                          }
                        >
                          {dueDate}
                        </span>
                        {overdue && (
                          <small className="receivables-overdue-label">
                            Quá hạn
                          </small>
                        )}
                      </td>
                      <td>
                        <div className="receivables-row-actions">
                          <button
                            type="button"
                            onClick={() =>
                              setExpanded(isExpanded ? null : item.id)
                            }
                            aria-expanded={isExpanded}
                          >
                            Giao dịch ({item.payments.length})
                          </button>
                          <Link href={"/admin/order/edit/" + item.id}>
                            Mở đơn
                          </Link>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr key={item.id + "-payments"}>
                        <td colSpan={6}>
                          <div className="receivables-payment-details">
                            {!item.payments.length ? (
                              <p>Chưa có giao dịch thu nào được ghi nhận.</p>
                            ) : (
                              item.payments.map((payment) => (
                                <div
                                  className="receivables-payment-row"
                                  key={payment.id}
                                >
                                  <div>
                                    <strong>{money(payment.amount)}</strong>
                                    <span>
                                      {providerName(payment.provider)}
                                    </span>
                                  </div>
                                  <div>
                                    <span>Mã chứng từ</span>
                                    <strong>{payment.reference}</strong>
                                  </div>
                                  <div>
                                    <span>Trạng thái</span>
                                    <strong>
                                      {payment.status === "paid"
                                        ? "Đã xác nhận"
                                        : payment.status === "pending"
                                          ? "Đang xử lý"
                                          : "Thất bại"}
                                    </strong>
                                  </div>
                                  <div>
                                    <span>Thời gian</span>
                                    <strong>
                                      {date(
                                        payment.paidAt || payment.createdAt
                                      )}
                                    </strong>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
        {loading && (
          <p
            className="receivables-loading"
            role="status"
          >
            Đang cập nhật danh sách công nợ...
          </p>
        )}
      </div>

      <footer className="receivables-pagination">
        <span>
          {data?.filteredCount || 0} đơn phù hợp · Trang {page} / {pageCount}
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
