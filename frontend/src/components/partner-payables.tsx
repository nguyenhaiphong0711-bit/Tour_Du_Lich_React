"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type Named = { id: string; name: string };
type Payment = {
  reference: string;
  amount: number;
  actor?: string;
  at?: string | null;
};
type PaymentRequest = {
  id?: string;
  _id?: string;
  reference: string;
  amount: number;
  note: string;
  status: "pending" | "approved" | "rejected";
  requestedAt?: string;
  decisionNote?: string;
};
type Payable = {
  id: string;
  partnerId: string;
  tourId: string;
  sourceExpenseId?: string;
  sourceExpenseTitle?: string;
  partnerName: string;
  tourName: string;
  reference: string;
  amount: number;
  paid: number;
  balance: number;
  dueAt: string;
  payments: Payment[];
  paymentRequests?: PaymentRequest[];
};
type ExpenseSource = {
  id: string;
  tourId: string;
  partnerId: string;
  payableId: string;
  title: string;
  actual: number;
  incurredAt: string;
};
type Summary = {
  count: number;
  amount: number;
  paid: number;
  balance: number;
  overdueCount: number;
  overdueBalance: number;
};
type Result = Summary & {
  items: Payable[];
  filteredCount: number;
  page: number;
  pageSize: number;
};
type Filter = "all" | "overdue" | "unpaid" | "partial" | "paid";

const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(value || 0);
const blank = () => ({
  partnerId: "",
  tourId: "",
  sourceExpenseId: "",
  reference: "",
  amount: 0,
  dueAt: ""
});
const emptySummary: Summary = {
  count: 0,
  amount: 0,
  paid: 0,
  balance: 0,
  overdueCount: 0,
  overdueBalance: 0
};

export default function PartnerPayables({
  partners,
  tours,
  expenses,
  sourceExpenseId,
  onCreated
}: {
  partners: Named[];
  tours: Named[];
  expenses: ExpenseSource[];
  sourceExpenseId: string;
  onCreated: () => Promise<void>;
}) {
  const [form, setForm] = useState(blank);
  const [items, setItems] = useState<Payable[]>([]);
  const [summary, setSummary] = useState<Summary>(emptySummary);
  const [page, setPage] = useState(1);
  const [filteredCount, setFilteredCount] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [partnerId, setPartnerId] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Payable | null>(null);
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState(0);
  const [requestNote, setRequestNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  useEffect(() => {
    if (sourceExpenseId) {
      setForm((current) => ({
        ...current,
        sourceExpenseId,
        partnerId: "",
        tourId: "",
        amount: 0
      }));
    }
  }, [sourceExpenseId]);

  const selectedExpense = expenses.find(
    (item) => item.id === form.sourceExpenseId && !item.payableId
  );

  const load = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      filter,
      q: search
    });
    if (partnerId) params.set("partnerId", partnerId);
    const result = await api<Result>(
      "/admin/business/payables?" + params.toString()
    );
    const data = result.data;
    setItems(data?.items || []);
    setSummary(data || emptySummary);
    setFilteredCount(data?.filteredCount || 0);
  }, [filter, page, partnerId, search]);

  useEffect(() => {
    void load().catch((loadError) =>
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không tải được công nợ đối tác."
      )
    );
  }, [load]);

  const save = async (event: FormEvent, isPayment = false) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const endpoint =
        isPayment && selected
          ? "/admin/business/payables/" + selected.id + "/payment-requests"
          : form.sourceExpenseId
            ? "/admin/business/payables/from-expense"
            : "/admin/business/payables";
      const body = isPayment
        ? { reference, amount, note: requestNote }
        : form.sourceExpenseId
          ? {
              expenseId: form.sourceExpenseId,
              reference: form.reference,
              dueAt: form.dueAt
            }
          : {
              partnerId: form.partnerId,
              tourId: form.tourId,
              reference: form.reference,
              amount: form.amount,
              dueAt: form.dueAt
            };
      await api(endpoint, {
        method: "POST",
        body: JSON.stringify(body)
      });
      if (isPayment) {
        setSelected(null);
        setReference("");
        setAmount(0);
        setRequestNote("");
      } else setForm(blank());
      setMessage(
        isPayment ? "Đã gửi đề nghị duyệt khoản chi." : "Đã tạo khoản công nợ."
      );
      await load();
      if (!isPayment) await onCreated();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Không lưu được dữ liệu."
      );
    } finally {
      setBusy(false);
    }
  };

  const exportReport = async () => {
    setExporting(true);
    setError("");
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
      const params = new URLSearchParams({ filter, q: search });
      if (partnerId) params.set("partnerId", partnerId);
      const response = await fetch(
        base + "/admin/business/payables/export?" + params.toString(),
        {
          credentials: "include",
          cache: "no-store"
        }
      );
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.message || "Không xuất được báo cáo.");
      }
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "bao-cao-cong-no-doi-tac.xlsx";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Không xuất được báo cáo."
      );
    } finally {
      setExporting(false);
    }
  };

  const pageCount = Math.max(1, Math.ceil(filteredCount / 30));

  return (
    <section className="panel workflow-panel partner-payables-panel">
      <div className="receivables-heading">
        <div>
          <span className="receivables-eyebrow">THEO DÕI CHI TIỀN</span>
          <h2>Công nợ đối tác</h2>
          <p>Đối chiếu chứng từ phải trả, các lần chi và số dư còn lại.</p>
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
        aria-label="Tổng hợp công nợ đối tác"
      >
        <article className="receivables-summary-card">
          <span>Tổng phải trả</span>
          <strong>{money(summary.amount)}</strong>
          <small>{summary.count} chứng từ</small>
        </article>
        <article className="receivables-summary-card">
          <span>Đã chi</span>
          <strong>{money(summary.paid)}</strong>
          <small>Theo sổ khoản chi đã ghi nhận</small>
        </article>
        <article className="receivables-summary-card is-overdue">
          <span>Còn phải trả</span>
          <strong>{money(summary.balance)}</strong>
          <small>
            {summary.overdueCount} khoản quá hạn ·{" "}
            {money(summary.overdueBalance)}
          </small>
        </article>
      </div>

      <form
        className="business-form partner-payable-create"
        onSubmit={(event) => void save(event)}
      >
        <label>
          Nguồn công nợ
          <select
            value={form.sourceExpenseId}
            onChange={(event) =>
              setForm({
                ...form,
                sourceExpenseId: event.target.value,
                partnerId: "",
                tourId: "",
                amount: 0
              })
            }
          >
            <option value="">Nhập công nợ thủ công</option>
            {expenses
              .filter(
                (item) => !item.payableId && item.partnerId && item.actual > 0
              )
              .map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                >
                  {item.title} · {money(item.actual)} ·{" "}
                  {item.incurredAt.slice(0, 10)}
                </option>
              ))}
          </select>
        </label>
        {selectedExpense ? (
          <div className="partner-payable-source-summary">
            <strong>{selectedExpense.title}</strong>
            <span>
              {partners.find((item) => item.id === selectedExpense.partnerId)
                ?.name || "Nhà cung cấp"}
              {" · "}
              {tours.find((item) => item.id === selectedExpense.tourId)?.name ||
                "Tour"}
              {" · "}
              Số thực chi: {money(selectedExpense.actual)}
            </span>
            <small>Số tiền công nợ do máy chủ lấy từ chi phí thực tế.</small>
          </div>
        ) : (
          <>
            <label>
              Đối tác
              <select
                required
                value={form.partnerId}
                onChange={(event) =>
                  setForm({ ...form, partnerId: event.target.value })
                }
              >
                <option value="">Chọn đối tác</option>
                {partners.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tour
              <select
                required
                value={form.tourId}
                onChange={(event) =>
                  setForm({ ...form, tourId: event.target.value })
                }
              >
                <option value="">Chọn tour</option>
                {tours.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Số tiền phải trả
              <input
                required
                type="number"
                min={1}
                max={1000000000000}
                step={1}
                value={form.amount || ""}
                onChange={(event) =>
                  setForm({ ...form, amount: Number(event.target.value) })
                }
              />
            </label>
          </>
        )}
        <label>
          Mã chứng từ
          <input
            required
            minLength={3}
            maxLength={100}
            value={form.reference}
            onChange={(event) =>
              setForm({ ...form, reference: event.target.value })
            }
          />
        </label>
        <label>
          Hạn trả
          <input
            required
            type="date"
            value={form.dueAt}
            onChange={(event) =>
              setForm({ ...form, dueAt: event.target.value })
            }
          />
        </label>
        <button disabled={busy}>
          {selectedExpense ? "Tạo công nợ từ khoản chi" : "Tạo công nợ"}
        </button>
      </form>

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

      <div className="receivables-toolbar">
        <label className="receivables-search">
          Tìm chứng từ, đối tác hoặc tour
          <input
            type="search"
            value={searchInput}
            placeholder="Nhập từ khóa"
            onChange={(event) => {
              setSearchInput(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Đối tác
          <select
            value={partnerId}
            onChange={(event) => {
              setPartnerId(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả đối tác</option>
            {partners.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tình trạng
          <select
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value as Filter);
              setPage(1);
            }}
          >
            <option value="all">Tất cả</option>
            <option value="overdue">Quá hạn</option>
            <option value="unpaid">Chưa chi</option>
            <option value="partial">Đã chi một phần</option>
            <option value="paid">Đã chi đủ</option>
          </select>
        </label>
      </div>

      <div className="partner-payable-list">
        {!items.length ? (
          <p className="receivables-empty">Không có khoản công nợ phù hợp.</p>
        ) : (
          items.map((item) => {
            const overdue =
              item.balance > 0 && new Date(item.dueAt).getTime() < Date.now();
            return (
              <article
                className="business-row partner-payable-row"
                key={item.id}
              >
                <div className="partner-payable-main">
                  <div>
                    <strong>{item.reference}</strong>
                    <span>
                      {item.partnerName} · {item.tourName}
                    </span>
                    {item.sourceExpenseTitle && (
                      <small>Liên kết chi phí: {item.sourceExpenseTitle}</small>
                    )}
                  </div>
                  <span
                    className={
                      "partner-payable-status" +
                      (overdue
                        ? " is-overdue"
                        : item.balance === 0
                          ? " is-paid"
                          : "")
                    }
                  >
                    {item.balance === 0
                      ? "Đã chi đủ"
                      : overdue
                        ? "Quá hạn"
                        : item.paid > 0
                          ? "Đã chi một phần"
                          : "Chưa chi"}
                  </span>
                </div>
                <div className="partner-payable-totals">
                  <span>
                    Phải trả <strong>{money(item.amount)}</strong>
                  </span>
                  <span>
                    Đã chi <strong>{money(item.paid)}</strong>
                  </span>
                  <span>
                    Còn lại <strong>{money(item.balance)}</strong>
                  </span>
                  <span>
                    Hạn trả{" "}
                    <strong>
                      {new Date(item.dueAt).toLocaleDateString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh"
                      })}
                    </strong>
                  </span>
                </div>
                <div className="partner-payable-actions">
                  <details>
                    <summary>Lịch sử chi ({item.payments.length})</summary>
                    {!item.payments.length ? (
                      <p>Chưa ghi nhận khoản chi.</p>
                    ) : (
                      item.payments.map((payment, index) => (
                        <div
                          className="partner-payable-payment"
                          key={payment.reference + "-" + index}
                        >
                          <span>{payment.reference}</span>
                          <strong>{money(payment.amount)}</strong>
                          <time>
                            {payment.at
                              ? new Date(payment.at).toLocaleString("vi-VN", {
                                  timeZone: "Asia/Ho_Chi_Minh"
                                })
                              : "—"}
                          </time>
                        </div>
                      ))
                    )}
                  </details>
                  <details>
                    <summary>
                      Đề nghị chi ({(item.paymentRequests || []).length})
                    </summary>
                    {!item.paymentRequests?.length ? (
                      <p>Chưa có đề nghị chi.</p>
                    ) : (
                      item.paymentRequests.map((paymentRequest) => (
                        <div
                          className="partner-payable-payment-request"
                          key={
                            paymentRequest.id ||
                            paymentRequest._id ||
                            paymentRequest.reference
                          }
                        >
                          <div>
                            <strong>{paymentRequest.reference}</strong>
                            <span>{paymentRequest.note}</span>
                            {paymentRequest.decisionNote && (
                              <small>
                                Ý kiến kế toán: {paymentRequest.decisionNote}
                              </small>
                            )}
                          </div>
                          <strong>{money(paymentRequest.amount)}</strong>
                          <span
                            className={
                              "partner-payable-request-status is-" +
                              paymentRequest.status
                            }
                          >
                            {paymentRequest.status === "approved"
                              ? "Đã duyệt"
                              : paymentRequest.status === "rejected"
                                ? "Bị từ chối"
                                : "Chờ duyệt"}
                          </span>
                        </div>
                      ))
                    )}
                  </details>
                  {item.balance > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(item);
                        setReference("");
                        setAmount(item.balance);
                        setRequestNote("");
                      }}
                    >
                      Đề nghị chi
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {selected && (
        <form
          className="business-form partner-payable-payment-form"
          onSubmit={(event) => void save(event, true)}
        >
          <strong>Đề nghị chi cho {selected.reference}</strong>
          <label>
            Mã chứng từ thanh toán
            <input
              required
              minLength={3}
              maxLength={100}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </label>
          <label>
            Số tiền đề nghị chi
            <input
              required
              type="number"
              min={1}
              max={selected.balance}
              step={1}
              value={amount || ""}
              onChange={(event) => setAmount(Number(event.target.value))}
            />
          </label>
          <label>
            Lý do đề nghị chi
            <textarea
              required
              minLength={3}
              maxLength={1000}
              value={requestNote}
              onChange={(event) => setRequestNote(event.target.value)}
            />
          </label>
          <small>
            Khoản chi chỉ được ghi vào sổ sau khi người có quyền tài chính
            duyệt.
          </small>
          <button disabled={busy}>Gửi đề nghị duyệt</button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setSelected(null)}
          >
            Hủy
          </button>
        </form>
      )}

      <footer className="receivables-pagination">
        <span>
          {filteredCount} khoản phù hợp · Trang {page} / {pageCount}
        </span>
        <div>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}
          >
            Trang trước
          </button>
          <button
            type="button"
            disabled={page >= pageCount}
            onClick={() => setPage((current) => current + 1)}
          >
            Trang sau
          </button>
        </div>
      </footer>
    </section>
  );
}
