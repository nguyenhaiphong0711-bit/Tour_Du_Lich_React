"use client";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api-client";

type CashflowReport = {
  period: { from: string; to: string };
  summary: {
    received: number;
    refunded: number;
    netReceived: number;
    paymentCount: number;
    refundCount: number;
    plannedExpenses: number;
    actualExpenses: number;
    recordedProfit: number;
    partnerPaid: number;
    partnerPaymentCount: number;
    settlementCount: number;
    settledRevenue: number;
    settlementProfit: number;
    settlementDifferenceCount: number;
    customerReceivable: number;
    customerReceivableCount: number;
    customerOverdue: number;
    customerOverdueCount: number;
    partnerPayable: number;
    partnerPayableCount: number;
    partnerOverdue: number;
    partnerOverdueCount: number;
  };
  incomingByProvider: Array<{
    provider: string;
    count: number;
    amount: number;
  }>;
  payments: Array<{
    at: string;
    reference: string;
    provider: string;
    amount: number;
    orderCode: string;
  }>;
  refunds: Array<{
    at: string;
    reference: string;
    amount: number;
    orderCode: string;
  }>;
  expenses: Array<{
    at: string;
    tourName: string;
    title: string;
    planned: number;
    actual: number;
  }>;
  partnerPayments: Array<{
    at: string;
    reference: string;
    payableReference: string;
    partnerName: string;
    tourName: string;
    amount: number;
  }>;
  settlements: Array<{
    departureId: string;
    departureDate: string | null;
    confirmedAt: string | null;
    tourName: string;
    orderCount: number;
    settledRevenue: number;
    ledgerRevenue: number;
    difference: number;
    actualExpenses: number;
    settledProfit: number;
  }>;
};

type ReportResponse = CashflowReport;

const localDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const money = (value: number) =>
  `${Number(value || 0).toLocaleString("vi-VN")} đ`;
const dateTime = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "—";
const dateOnly = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleDateString("vi-VN", { timeZone: "UTC" })
    : "—";

export default function FinanceCashflowReport() {
  const today = localDate(new Date());
  const [from, setFrom] = useState(() => `${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [report, setReport] = useState<CashflowReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const params = new URLSearchParams({ from, to });
      const result = await api<ReportResponse>(
        `/admin/finance-report/list?${params}`
      );
      setReport(result.data as CashflowReport);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không tải được báo cáo tài chính."
      );
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const exportWorkbook = async () => {
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
      const params = new URLSearchParams({ from, to });
      const response = await fetch(
        `${base}/admin/finance-report/export?${params}`,
        {
          credentials: "include",
          cache: "no-store"
        }
      );
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new ApiError(
          body?.message || "Không xuất được báo cáo Excel.",
          response.status
        );
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `bao-cao-dong-tien-${from}-den-${to}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Đã tải báo cáo dòng tiền theo kỳ đã chọn.");
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Không xuất được báo cáo Excel."
      );
    } finally {
      setExporting(false);
    }
  };

  const summary = report?.summary;
  const metrics = summary
    ? ([
        [
          "Tiền thu thành công",
          summary.received,
          `${summary.paymentCount} giao dịch`
        ],
        [
          "Hoàn tiền đã xong",
          summary.refunded,
          `${summary.refundCount} giao dịch`
        ],
        ["Thu ròng trong kỳ", summary.netReceived, "Thu trừ hoàn"],
        [
          "Chi phí ghi nhận",
          summary.actualExpenses,
          `Dự toán ${money(summary.plannedExpenses)}`
        ],
        [
          "Đã chi đối tác",
          summary.partnerPaid,
          `${summary.partnerPaymentCount} lần chi`
        ],
        [
          "Dư khách còn phải thu",
          summary.customerReceivable,
          `${summary.customerReceivableCount} đơn · quá hạn ${money(summary.customerOverdue)}`
        ],
        [
          "Dư phải trả đối tác",
          summary.partnerPayable,
          `${summary.partnerPayableCount} khoản · quá hạn ${money(summary.partnerOverdue)}`
        ],
        [
          "Chuyến có snapshot",
          summary.settledRevenue,
          `${summary.settlementCount} chuyến · ${summary.settlementDifferenceCount} chênh lệch`
        ]
      ] as const)
    : [];

  return (
    <section className="panel workflow-panel finance-cashflow-report">
      <div className="row between">
        <div>
          <h2>Dòng tiền và đối soát tài chính</h2>
          <p>
            Giao dịch thu/hoàn theo thời điểm phát sinh; công nợ là số dư hiện
            tại.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void exportWorkbook()}
          disabled={!report || exporting || loading}
        >
          {exporting ? "Đang tạo Excel…" : "Xuất Excel"}
        </button>
      </div>

      <div className="phone-order-grid">
        <label>
          Từ ngày
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          Đến ngày
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? "Đang tải…" : "Cập nhật báo cáo"}
        </button>
      </div>

      {error && (
        <p
          className="form-error"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="form-success"
          role="status"
        >
          {notice}
        </p>
      )}
      {loading && !report && <p role="status">Đang tổng hợp giao dịch…</p>}

      {summary && (
        <>
          <div className="metric-grid">
            {metrics.map(([label, value, detail]) => (
              <article
                className="metric-card"
                key={label}
              >
                <span>{label}</span>
                <strong className="metric-value">{money(value)}</strong>
                <small>{detail}</small>
              </article>
            ))}
          </div>

          <section className="workflow-panel">
            <h3>Snapshot chuyến và sổ giao dịch</h3>
            <p>
              Chênh lệch là tín hiệu cần kiểm tra; báo cáo không chỉnh sửa
              snapshot đã xác nhận.
            </p>
            {!report?.settlements.length ? (
              <p>Không có chuyến xác nhận quyết toán trong kỳ.</p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Tour / ngày đi</th>
                      <th>Ngày chốt</th>
                      <th>Đơn</th>
                      <th>Snapshot</th>
                      <th>Thu ròng từ giao dịch</th>
                      <th>Chênh lệch</th>
                      <th>Lợi nhuận snapshot</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.settlements.slice(0, 200).map((row) => (
                      <tr key={row.departureId}>
                        <td>
                          {row.tourName}
                          <br />
                          <small>{dateOnly(row.departureDate)}</small>
                        </td>
                        <td>{dateTime(row.confirmedAt)}</td>
                        <td>{row.orderCount}</td>
                        <td>{money(row.settledRevenue)}</td>
                        <td>{money(row.ledgerRevenue)}</td>
                        <td
                          className={
                            row.difference
                              ? "status-pill is-warning"
                              : "status-pill is-resolved"
                          }
                        >
                          {money(row.difference)}
                        </td>
                        <td>{money(row.settledProfit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {report.settlements.length > 200 && (
                  <p>
                    Đang hiển thị 200/{report.settlements.length} chuyến; Excel
                    có toàn bộ danh sách.
                  </p>
                )}
              </div>
            )}
          </section>

          <div className="two-column-grid">
            <section className="workflow-panel">
              <h3>Tiền thu theo kênh</h3>
              {!report?.incomingByProvider.length ? (
                <p>Không có giao dịch thu thành công trong kỳ.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Kênh</th>
                      <th>Giao dịch</th>
                      <th>Tổng thu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.incomingByProvider.map((row) => (
                      <tr key={row.provider}>
                        <td>{row.provider}</td>
                        <td>{row.count}</td>
                        <td>{money(row.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section className="workflow-panel">
              <h3>Phân biệt số liệu</h3>
              <ul>
                <li>Thu và hoàn lấy từ giao dịch đã thành công trong kỳ.</li>
                <li>
                  Chi phí dự toán/thực tế lấy từ sổ chi phí theo ngày phát sinh.
                </li>
                <li>
                  Đã chi đối tác lấy từ từng lần thanh toán trong sổ công nợ.
                </li>
                <li>
                  Dư nợ khách/đối tác là số dư hiện tại, không cộng vào dòng
                  tiền kỳ.
                </li>
              </ul>
            </section>
          </div>

          <section className="workflow-panel">
            <h3>Giao dịch gần đây</h3>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Thời điểm</th>
                    <th>Loại</th>
                    <th>Mã đơn / đối tác</th>
                    <th>Chứng từ</th>
                    <th>Số tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ...report.payments.map((row) => ({
                      at: row.at,
                      kind: "Thu",
                      subject: row.orderCode,
                      reference: row.reference,
                      amount: row.amount
                    })),
                    ...report.refunds.map((row) => ({
                      at: row.at,
                      kind: "Hoàn tiền",
                      subject: row.orderCode,
                      reference: row.reference,
                      amount: -row.amount
                    })),
                    ...report.partnerPayments.map((row) => ({
                      at: row.at,
                      kind: "Chi đối tác",
                      subject: row.partnerName,
                      reference: row.reference,
                      amount: -row.amount
                    }))
                  ]
                    .sort(
                      (a, b) =>
                        new Date(b.at).getTime() - new Date(a.at).getTime()
                    )
                    .slice(0, 100)
                    .map((row, index) => (
                      <tr key={`${row.kind}-${row.reference}-${index}`}>
                        <td>{dateTime(row.at)}</td>
                        <td>{row.kind}</td>
                        <td>{row.subject}</td>
                        <td>{row.reference || "—"}</td>
                        <td>{money(row.amount)}</td>
                      </tr>
                    ))}
                  {!report.payments.length &&
                    !report.refunds.length &&
                    !report.partnerPayments.length && (
                      <tr>
                        <td colSpan={5}>Không có giao dịch trong kỳ.</td>
                      </tr>
                    )}
                </tbody>
              </table>
              <small>
                Chi phí ghi nhận được tổng hợp riêng vì không đồng nghĩa với
                khoản tiền đã chi.
              </small>
            </div>
          </section>
        </>
      )}
    </section>
  );
}
