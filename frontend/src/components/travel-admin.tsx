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
  total: number;
  paidAmount: number;
  balanceDueAt?: string;
};
type Data = {
  requests: Request[];
  tours: Tour[];
  departures: Departure[];
  installments: Installment[];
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
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const result = await api<Data>("/admin/travel/list");
    setData(result.data || null);
  }, []);
  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [load]);
  const run = async (path: string, body: unknown) => {
    setBusy(true);
    setMessage("");
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) });
      await load();
      setSelected("");
      setNote("");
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
      <section className="panel workflow-panel">
        <h2>Ghi nhận khoản thu tiền mặt / chuyển khoản</h2>
        <form
          className="business-form"
          onSubmit={record}
        >
          <label>
            Đơn đặt cọc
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
                  {row.code} · Còn {money(row.total - (row.paidAmount || 0))}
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
