"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { money } from "./tours";

type Request = {
  id: string;
  customerId: string;
  orderId: string;
  kind: string;
  status: string;
  reason: string;
  guests: number;
  amount: number;
  note: string;
};
type Tour = { id: string; name: string; managedDepartures?: boolean };
type Departure = { id: string; tourId: string; departureDate: string };
type Installment = {
  id: string;
  code: string;
  fullName: string;
  total: number;
  paidAmount: number;
  paymentPlan: string;
  paymentMethod: string;
  balanceDueAt?: string;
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
};
type Data = {
  requests: Request[];
  tours: Tour[];
  departures: Departure[];
  installments: Installment[];
  refunds: Refund[];
};
const names: Record<string, string> = {
  cancel: "Hủy đơn",
  reschedule: "Đổi lịch",
  quote: "Báo giá",
  pending: "Chờ xử lý",
  quoted: "Đã báo giá",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  booked: "Đã đặt"
};
const date = (value: string) =>
  new Date(value).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default function TravelAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [selected, setSelected] = useState("");
  const [tourId, setTourId] = useState("");
  const [departureId, setDepartureId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [itinerary, setItinerary] = useState("");
  const [orderId, setOrderId] = useState("");
  const [reference, setReference] = useState("");
  const [receipt, setReceipt] = useState("");
  const [refundReference, setRefundReference] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const result = await api<Data>("/admin/travel/list");
    setData(result.data || null);
  }, []);
  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [load]);
  const run = async (path: string, body: unknown, method = "POST") => {
    setBusy(true);
    setMessage("");
    try {
      await api(path, { method, body: JSON.stringify(body) });
      await load();
      setSelected("");
      setNote("");
      setRefundNote("");
      setRefundReference("");
      setMessage("Đã lưu.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể lưu.");
    } finally {
      setBusy(false);
    }
  };
  const request = data?.requests.find((row) => row.id === selected);
  const decide = (action: string) =>
    void run("/admin/travel/" + selected + "/decision", {
      action,
      note,
      ...(action === "quote"
        ? { tourId, departureId, amount: Number(amount), itinerary }
        : {})
    });
  const record = (event: FormEvent) => {
    event.preventDefault();
    void run("/admin/travel/installments/" + orderId, {
      amount: Number(receipt),
      reference
    });
  };
  return (
    <div className="business-page">
      {message && <p role="status">{message}</p>}
      <section className="panel workflow-panel">
        <h2>Yêu cầu của khách</h2>
        {!data?.requests.length && <p>Chưa có yêu cầu.</p>}
        {data?.requests.map((row) => (
          <article
            className="business-row"
            key={row.id}
          >
            <strong>
              {names[row.kind]} · {names[row.status]}
            </strong>
            <p>{row.reason}</p>
            <p>
              Khách: {row.customerId} {row.orderId && "· Đơn: " + row.orderId}
            </p>
            {row.status === "pending" && (
              <button
                onClick={() => {
                  setSelected(row.id);
                  setTourId("");
                  setDepartureId("");
                  setAmount("");
                  setItinerary("");
                  setNote("");
                }}
              >
                Xử lý
              </button>
            )}
          </article>
        ))}
        {request && (
          <div className="business-form">
            <h3>
              {names[request.kind]} · {request.reason}
            </h3>
            {request.kind === "quote" && (
              <>
                <p>{request.guests} khách</p>
                <label>
                  Tour
                  <select
                    value={tourId}
                    onChange={(event) => {
                      setTourId(event.target.value);
                      setDepartureId("");
                    }}
                  >
                    <option value="">Chọn tour</option>
                    {data?.tours.map((tour) => (
                      <option
                        key={tour.id}
                        value={tour.id}
                      >
                        {tour.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Lịch
                  <select
                    value={departureId}
                    onChange={(event) => setDepartureId(event.target.value)}
                  >
                    <option value="">Chọn lịch nếu có</option>
                    {data?.departures
                      .filter((row) => row.tourId === tourId)
                      .map((row) => (
                        <option
                          key={row.id}
                          value={row.id}
                        >
                          {date(row.departureDate)}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Lịch trình theo yêu cầu
                  <textarea
                    maxLength={10000}
                    value={itinerary}
                    onChange={(event) => setItinerary(event.target.value)}
                  />
                </label>
                <label>
                  Giá mỗi người
                  <input
                    type="number"
                    min={1}
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                  />
                </label>
              </>
            )}
            <label>
              Ghi chú gửi khách
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <button
              disabled={
                busy ||
                (request.kind === "quote" && (!tourId || Number(amount) < 1))
              }
              onClick={() =>
                decide(request.kind === "quote" ? "quote" : "approve")
              }
            >
              Duyệt
            </button>
            <button
              disabled={busy}
              onClick={() => decide("reject")}
            >
              Từ chối
            </button>
            <button onClick={() => setSelected("")}>Đóng</button>
          </div>
        )}
      </section>
      <section className="panel workflow-panel travel-refund-admin">
        <div className="travel-refund-admin-heading">
          <div>
            <span>ĐỐI SOÁT SAU HỦY ĐƠN</span>
            <h2>Hoàn tiền khách hàng</h2>
            <p>
              Duyệt hồ sơ trước; chỉ xác nhận hoàn tất sau khi chuyển tiền và có
              mã giao dịch.
            </p>
          </div>
          <span className="travel-refund-total">
            {data?.refunds.length || 0} hồ sơ
          </span>
        </div>
        {!data?.refunds.length && <p>Chưa có hồ sơ hoàn tiền.</p>}
        <div className="travel-refund-list">
          {data?.refunds.map((refund) => (
            <article
              className="travel-refund-admin-card"
              key={refund.id}
            >
              <div className="travel-refund-admin-main">
                <div>
                  <strong>
                    Đơn {refund.orderCode || refund.orderId.slice(-8)}
                  </strong>
                  <p>{refund.reason}</p>
                  {refund.note && (
                    <p className="muted">Ghi chú: {refund.note}</p>
                  )}
                  {refund.reference && (
                    <p className="muted">Mã đối soát: {refund.reference}</p>
                  )}
                </div>
                <div className="travel-refund-admin-value">
                  <strong>{money(refund.amount)}</strong>
                  <span
                    className={"travel-refund-admin-status is-" + refund.status}
                  >
                    {refund.status === "requested"
                      ? "Chờ duyệt"
                      : refund.status === "approved"
                        ? "Đã duyệt"
                        : refund.status === "completed"
                          ? "Đã hoàn"
                          : "Từ chối"}
                  </span>
                </div>
              </div>
              {refund.status !== "completed" &&
                refund.status !== "rejected" && (
                  <div className="travel-refund-admin-controls">
                    <label>
                      Ghi chú xử lý
                      <input
                        value={refundNote}
                        maxLength={1000}
                        onChange={(event) => setRefundNote(event.target.value)}
                        placeholder="Thông tin gửi khách (không bắt buộc)"
                      />
                    </label>
                    {refund.status === "approved" && (
                      <label>
                        Mã giao dịch hoàn
                        <input
                          value={refundReference}
                          maxLength={100}
                          onChange={(event) =>
                            setRefundReference(event.target.value)
                          }
                          placeholder="Mã chuyển khoản hoặc chứng từ"
                        />
                      </label>
                    )}
                    <div className="business-actions">
                      {refund.status === "requested" ? (
                        <>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(
                                "/admin/operations/refund/" + refund.id,
                                { status: "approved", note: refundNote },
                                "PATCH"
                              )
                            }
                          >
                            Duyệt hồ sơ
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(
                                "/admin/operations/refund/" + refund.id,
                                { status: "rejected", note: refundNote },
                                "PATCH"
                              )
                            }
                          >
                            Từ chối
                          </button>
                        </>
                      ) : (
                        <button
                          disabled={busy || !refundReference.trim()}
                          onClick={() =>
                            void run(
                              "/admin/operations/refund/" + refund.id,
                              {
                                status: "completed",
                                reference: refundReference,
                                note: refundNote
                              },
                              "PATCH"
                            )
                          }
                        >
                          Xác nhận đã chuyển hoàn
                        </button>
                      )}
                    </div>
                  </div>
                )}
            </article>
          ))}
        </div>
      </section>
      <section className="panel workflow-panel">
        <h2>Ghi nhận khoản thu tiền mặt / chuyển khoản</h2>
        <p>
          Chọn đơn còn công nợ, nhập đúng khoản đã nhận và mã chứng từ để lưu
          dấu vết giao dịch.
        </p>
        <form
          className="business-form"
          onSubmit={record}
        >
          <label>
            Đơn còn khoản phải thu
            <select
              required
              value={orderId}
              onChange={(event) => setOrderId(event.target.value)}
            >
              <option value="">Chọn đơn</option>
              {data?.installments.map((row) => (
                <option
                  key={row.id}
                  value={row.id}
                >
                  {row.code} · {row.fullName} · Còn{" "}
                  {money(row.total - (row.paidAmount || 0))}
                </option>
              ))}
            </select>
          </label>
          <label>
            Số tiền đã nhận
            <input
              required
              type="number"
              min={1}
              value={receipt}
              onChange={(event) => setReceipt(event.target.value)}
            />
          </label>
          <label>
            Mã chứng từ duy nhất
            <input
              required
              minLength={4}
              maxLength={40}
              pattern="[A-Za-z0-9]+"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </label>
          <button disabled={busy}>Ghi nhận khoản thu</button>
        </form>
      </section>
    </div>
  );
}
