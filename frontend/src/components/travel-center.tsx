"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { money } from "./tours";

type Order = {
  id: string;
  code: string;
  status: string;
  paymentStatus: string;
  items: { name: string; departureDate?: string; departureId?: string }[];
};
type Request = {
  id: string;
  kind: string;
  status: string;
  reason: string;
  amount: number;
  note: string;
  itinerary?: string;
  orderId?: string;
};
type Refund = {
  id: string;
  orderId: string;
  orderCode: string;
  amount: number;
  reason: string;
  status: "requested" | "approved" | "completed" | "rejected";
  reference?: string;
  note?: string;
  createdAt: string;
  completedAt?: string;
};
type Notice = { id: string; title: string; message: string; readAt?: string };
type PaymentEntry = {
  id: string;
  orderId: string;
  orderCode: string;
  orderTotal: number;
  paidAmount: number;
  balanceDueAt?: string | null;
  orderPaymentStatus: string;
  orderStatus: string;
  paymentPlan: string;
  amount: number;
  status: "pending" | "paid" | "failed";
  provider: "vnpay" | "zalopay" | "manual";
  reference: string;
  providerTransaction?: string;
  createdAt: string;
  paidAt?: string | null;
};
const paymentStatus = (status: PaymentEntry["status"]) =>
  status === "paid"
    ? "Đã xác nhận"
    : status === "failed"
      ? "Thất bại"
      : "Đang xử lý";
const paymentMethod = (provider: PaymentEntry["provider"]) =>
  provider === "manual"
    ? "Tiền mặt / chuyển khoản"
    : provider === "vnpay"
      ? "VNPay"
      : "ZaloPay";
type Schedule = { id: string; departureDate: string; priceNewAdult: number };
const labels: Record<string, string> = {
  cancel: "Hủy đơn",
  reschedule: "Đổi lịch",
  quote: "Tour theo yêu cầu",
  pending: "Chờ xử lý",
  quoted: "Đã báo giá",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  booked: "Đã đặt"
};
const date = (value: string) =>
  new Date(value).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default function TravelCenter({
  orders,
  view = "all"
}: {
  orders: Order[];
  view?: "all" | "requests" | "tickets" | "notifications" | "payments";
}) {
  const router = useRouter();
  const [requests, setRequests] = useState<Request[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [receiptPayment, setReceiptPayment] = useState<PaymentEntry | null>(
    null
  );
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [kind, setKind] = useState("quote");
  const [orderId, setOrderId] = useState("");
  const [index, setIndex] = useState(0);
  const [departureId, setDepartureId] = useState("");
  const [reason, setReason] = useState("");
  const [guests, setGuests] = useState(1);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const [r, n, f, p] = await Promise.all([
      api<Request[]>("/travel/requests"),
      api<Notice[]>("/travel/notices"),
      api<Refund[]>("/travel/refunds"),
      api<PaymentEntry[]>("/customer/payments")
    ]);
    setRequests(r.data || []);
    setNotices(n.data || []);
    setRefunds(f.data || []);
    setPayments(p.data || []);
  }, []);
  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [load]);
  useEffect(() => {
    setSchedules([]);
    setDepartureId("");
    if (kind !== "reschedule" || !orderId) return;
    const controller = new AbortController();
    api<Schedule[]>("/travel/schedules/" + orderId + "/" + index, {
      signal: controller.signal
    })
      .then((result) => setSchedules(result.data || []))
      .catch((error) => {
        if (!controller.signal.aborted) setMessage(error.message);
      });
    return () => controller.abort();
  }, [kind, orderId, index]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try {
      await action();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể xử lý.");
    } finally {
      setBusy(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api("/travel/requests", {
        method: "POST",
        body: JSON.stringify({
          kind,
          orderId: kind === "quote" ? "" : orderId,
          itemIndex: index,
          departureId: kind === "reschedule" ? departureId : "",
          reason,
          guests
        })
      });
      setReason("");
      setMessage("Đã gửi yêu cầu.");
    });
  };
  return (
    <>
      {(view === "all" || view === "requests") && (
        <section className="panel">
          <h2>Yêu cầu và báo giá</h2>
          <p>
            Hủy trước 48 giờ được hoàn 100% khoản đã thu, từ 24 đến dưới 48 giờ
            được hoàn 50%. Dưới 24 giờ vui lòng liên hệ điều hành.
          </p>
          {message && <p role="status">{message}</p>}
          <form
            className="business-form"
            onSubmit={submit}
          >
            <label>
              Loại yêu cầu
              <select
                value={kind}
                onChange={(event) => setKind(event.target.value)}
              >
                {["quote", "cancel", "reschedule"].map((value) => (
                  <option
                    key={value}
                    value={value}
                  >
                    {labels[value]}
                  </option>
                ))}
              </select>
            </label>
            {kind !== "quote" && (
              <label>
                Đơn hàng
                <select
                  required
                  value={orderId}
                  onChange={(event) => {
                    setOrderId(event.target.value);
                    setIndex(0);
                  }}
                >
                  <option value="">Chọn đơn</option>
                  {orders
                    .filter((order) => order.status === "initial")
                    .map((order) => (
                      <option
                        key={order.id}
                        value={order.id}
                      >
                        {order.code}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {kind === "reschedule" && orderId && (
              <>
                <label>
                  Tour
                  <select
                    value={index}
                    onChange={(event) => setIndex(Number(event.target.value))}
                  >
                    {orders
                      .find((order) => order.id === orderId)
                      ?.items.map((item, i) => (
                        <option
                          key={i}
                          value={i}
                        >
                          {item.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Lịch mới
                  <select
                    required
                    value={departureId}
                    onChange={(event) => setDepartureId(event.target.value)}
                  >
                    <option value="">Chọn lịch còn chỗ</option>
                    {schedules.map((row) => (
                      <option
                        key={row.id}
                        value={row.id}
                      >
                        {date(row.departureDate)} · {money(row.priceNewAdult)}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {kind === "quote" && (
              <label>
                Số khách người lớn
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={guests}
                  onChange={(event) => setGuests(Number(event.target.value))}
                />
              </label>
            )}
            <label>
              Nội dung
              <textarea
                required
                minLength={5}
                maxLength={2000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            <button disabled={busy}>Gửi yêu cầu</button>
          </form>
          {refunds.length > 0 && (
            <section
              className="customer-refunds"
              aria-labelledby="customer-refunds-title"
            >
              <div className="customer-refunds-heading">
                <div>
                  <span className="customer-refunds-eyebrow">
                    MINH BẠCH GIAO DỊCH
                  </span>
                  <h3 id="customer-refunds-title">Theo dõi hoàn tiền</h3>
                </div>
                <span className="customer-refunds-count">
                  {refunds.length} hồ sơ
                </span>
              </div>
              <div className="customer-refunds-list">
                {refunds.map((refund) => (
                  <article
                    className="customer-refund-card"
                    key={refund.id}
                  >
                    <div className="customer-refund-topline">
                      <div>
                        <strong>
                          Đơn {refund.orderCode || refund.orderId.slice(-8)}
                        </strong>
                        <span>{date(refund.createdAt)}</span>
                      </div>
                      <span
                        className={"customer-refund-status is-" + refund.status}
                      >
                        {refund.status === "requested"
                          ? "Đang tiếp nhận"
                          : refund.status === "approved"
                            ? "Đã duyệt hoàn"
                            : refund.status === "completed"
                              ? "Đã hoàn tiền"
                              : "Không được duyệt"}
                      </span>
                    </div>
                    <div className="customer-refund-amount">
                      {money(refund.amount)}
                    </div>
                    <p className="customer-refund-reason">{refund.reason}</p>
                    {refund.note && (
                      <p className="customer-refund-note">{refund.note}</p>
                    )}
                    {refund.status === "completed" && refund.reference && (
                      <p className="customer-refund-reference">
                        Mã giao dịch: <strong>{refund.reference}</strong>
                      </p>
                    )}
                    <ol
                      className="customer-refund-steps"
                      aria-label="Tiến độ hoàn tiền"
                    >
                      <li className="done">Đã ghi nhận</li>
                      <li
                        className={refund.status !== "requested" ? "done" : ""}
                      >
                        Duyệt hồ sơ
                      </li>
                      <li
                        className={refund.status === "completed" ? "done" : ""}
                      >
                        Chuyển hoàn
                      </li>
                    </ol>
                  </article>
                ))}
              </div>
            </section>
          )}
          {requests.map((row) => (
            <article
              className="business-row"
              key={row.id}
            >
              <strong>
                {labels[row.kind]} · {labels[row.status]}
              </strong>
              <p>{row.reason}</p>
              {row.amount > 0 && (
                <p>
                  {row.kind === "quote" ? "Giá mỗi người" : "Dự kiến hoàn"}·{" "}
                  {money(row.amount)}
                </p>
              )}
              {row.note && <p>{row.note}</p>}
              {row.itinerary && (
                <p style={{ whiteSpace: "pre-wrap" }}>{row.itinerary}</p>
              )}
              {row.status === "quoted" && (
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const result = await api<{ code: string; phone: string }>(
                        "/travel/requests/" + row.id + "/accept",
                        { method: "POST" }
                      );
                      if (result.data?.code && result.data?.phone) {
                        router.push(
                          "/order/success?" +
                            new URLSearchParams({
                              orderCode: result.data.code,
                              phone: result.data.phone
                            })
                        );
                      }
                    })
                  }
                >
                  Chấp nhận báo giá
                </button>
              )}
            </article>
          ))}
        </section>
      )}
      {(view === "all" || view === "payments") && (
        <section className="customer-payments">
          <div className="customer-payments-heading">
            <div>
              <span className="customer-payments-eyebrow">
                GIAO DỊCH CỦA BẠN
              </span>
              <h2>Lịch sử thanh toán</h2>
              <p>Theo dõi từng khoản đã ghi nhận cho các đơn đặt tour.</p>
            </div>
            <span className="customer-payments-count">
              {payments.length} giao dịch
            </span>
          </div>
          {!payments.length ? (
            <div className="customer-payments-empty">
              <strong>Chưa có giao dịch thanh toán</strong>
              <p>
                Khi bạn thanh toán hoặc nhân viên xác nhận khoản thu, giao dịch
                sẽ xuất hiện tại đây.
              </p>
            </div>
          ) : (
            <div className="customer-payments-list">
              {payments.map((payment) => (
                <article
                  className="customer-payment-card"
                  key={payment.id}
                >
                  <div className="customer-payment-card-top">
                    <div>
                      <span className="customer-payment-label">
                        ĐƠN ĐẶT TOUR
                      </span>
                      <h3>{payment.orderCode || "Đơn tour"}</h3>
                    </div>
                    <span
                      className={"customer-payment-status is-" + payment.status}
                    >
                      {paymentStatus(payment.status)}
                    </span>
                  </div>
                  <div className="customer-payment-facts">
                    <div>
                      <span>Khoản thanh toán</span>
                      <strong>{money(payment.amount)}</strong>
                    </div>
                    <div>
                      <span>Hình thức</span>
                      <strong>{paymentMethod(payment.provider)}</strong>
                    </div>
                    <div>
                      <span>Thời gian ghi nhận</span>
                      <strong>
                        {date(payment.paidAt || payment.createdAt)}
                      </strong>
                    </div>
                    <div>
                      <span>Mã giao dịch</span>
                      <strong>
                        {payment.providerTransaction || payment.reference}
                      </strong>
                    </div>
                  </div>
                  <div className="customer-payment-footer">
                    <span>
                      Đã thanh toán {money(payment.paidAmount)} /{" "}
                      {money(payment.orderTotal)}
                    </span>
                    {payment.status === "paid" && (
                      <button
                        type="button"
                        className="customer-payment-receipt-button"
                        onClick={() => setReceiptPayment(payment)}
                      >
                        Xem biên nhận
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
      {receiptPayment && (
        <div
          className="customer-receipt-overlay"
          role="presentation"
          onClick={() => setReceiptPayment(null)}
        >
          <section
            className="payment-receipt-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-receipt-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="customer-receipt-close"
              onClick={() => setReceiptPayment(null)}
              aria-label="Đóng biên nhận"
            >
              ×
            </button>
            <span className="customer-payments-eyebrow">TOUR DU LỊCH</span>
            <h2 id="payment-receipt-title">Biên nhận thanh toán</h2>
            <p className="customer-receipt-subtitle">
              Xác nhận khoản thanh toán đã được hệ thống ghi nhận.
            </p>
            <dl className="customer-receipt-details">
              <div>
                <dt>Mã biên nhận</dt>
                <dd>{receiptPayment.reference}</dd>
              </div>
              <div>
                <dt>Mã đơn tour</dt>
                <dd>{receiptPayment.orderCode}</dd>
              </div>
              <div>
                <dt>Hình thức</dt>
                <dd>{paymentMethod(receiptPayment.provider)}</dd>
              </div>
              <div>
                <dt>Thời gian xác nhận</dt>
                <dd>
                  {date(receiptPayment.paidAt || receiptPayment.createdAt)}
                </dd>
              </div>
              <div>
                <dt>Tổng giá trị đơn</dt>
                <dd>{money(receiptPayment.orderTotal)}</dd>
              </div>
              <div>
                <dt>Đã thu đến hiện tại</dt>
                <dd>{money(receiptPayment.paidAmount)}</dd>
              </div>
            </dl>
            <div className="customer-receipt-total">
              <span>Khoản thanh toán này</span>
              <strong>{money(receiptPayment.amount)}</strong>
            </div>
            <p className="customer-receipt-note">
              Biên nhận xác nhận giao dịch trong hệ thống, không thay thế hóa
              đơn tài chính.
            </p>
            <div className="customer-receipt-actions">
              <a
                className="customer-payment-receipt-button"
                href={
                  "/api/v1/customer/payments/" +
                  receiptPayment.id +
                  "/receipt.pdf"
                }
              >
                Tải biên nhận PDF
              </a>
              <button
                type="button"
                className="customer-account-secondary-button"
                onClick={() => setReceiptPayment(null)}
              >
                Đóng
              </button>
            </div>
          </section>
        </div>
      )}
      {(view === "all" || view === "tickets") && (
        <section className="panel">
          <h2>Vé điện tử</h2>
          {orders
            .filter(
              (order) =>
                order.paymentStatus === "paid" && order.status !== "cancel"
            )
            .flatMap((order) =>
              order.items.map((item, index) => (
                <p key={order.id + index}>
                  <a href={"/api/v1/travel/tickets/" + order.id + "/" + index}>
                    {order.code} · {item.name} · Tải vé PDF
                  </a>
                </p>
              ))
            )}
        </section>
      )}
      {(view === "all" || view === "notifications") && (
        <section className="panel">
          <h2>Thông báo</h2>
          {!notices.length && <p>Chưa có thông báo.</p>}
          {notices.map((row) => (
            <article
              className="business-row"
              key={row.id}
            >
              <strong>{row.title}</strong>
              <p>{row.message}</p>
              {!row.readAt && (
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await api("/travel/notices/" + row.id, {
                        method: "PATCH"
                      });
                    })
                  }
                >
                  Đánh dấu đã đọc
                </button>
              )}
            </article>
          ))}
        </section>
      )}
    </>
  );
}
