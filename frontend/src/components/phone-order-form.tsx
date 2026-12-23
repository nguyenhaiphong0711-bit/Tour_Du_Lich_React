"use client";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import PhoneOrderPaymentLink from "./phone-order-payment-link";

type City = { id: string; name: string };
type Tour = {
  id: string;
  managedDepartures?: boolean;
  departures?: import("@/types/api").Departure[];
  name: string;
  departureDate: string;
  locations: string[];
  priceNewAdult: number;
  priceNewChildren: number;
  priceNewBaby: number;
  stockAdult: number;
  stockChildren: number;
  stockBaby: number;
};
type Line = {
  key: number;
  tourId: string;
  departureId?: string;
  locationFrom: string;
  quantityAdult: number;
  quantityChildren: number;
  quantityBaby: number;
};
export type Options = { tours?: Tour[]; cities?: City[] };
type PaymentMethod = "money" | "bank" | "vnpay" | "zalopay";

const newLine = (key: number): Line => ({
  key,
  tourId: "",
  locationFrom: "",
  quantityAdult: 1,
  quantityChildren: 0,
  quantityBaby: 0
});
const money = (value: number) =>
  Math.round(value || 0).toLocaleString("vi-VN") + " ₫";
const date = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date(value));
const requestKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");

export default function PhoneOrderForm({ initial }: { initial: Options }) {
  const [tours, setTours] = useState<Tour[]>(initial.tours || []);
  const [cities, setCities] = useState<City[]>(initial.cities || []);
  const [lines, setLines] = useState<Line[]>([newLine(1)]);
  const nextKey = useRef(2);
  const pending = useRef<{ payload: string; id: string } | null>(null);
  const [keyword, setKeyword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [reminderOptIn, setReminderOptIn] = useState(false);
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("money");
  const [coupon, setCoupon] = useState("");
  const [quote, setQuote] = useState<{
    total: number;
    discount: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{
    id: string;
    code: string;
    phone: string;
  } | null>(null);

  const changeLine = (key: number, patch: Partial<Line>) => {
    setLines((previous) =>
      previous.map((line) => (line.key === key ? { ...line, ...patch } : line))
    );
    setQuote(null);
  };
  const search = async () => {
    setError("");
    try {
      const result = await api<Options>(
        "/admin/phone-order/options?keyword=" + encodeURIComponent(keyword)
      );
      setTours((previous) => [
        ...previous.filter(
          (item) => !result.data?.tours?.some((t) => t.id === item.id)
        ),
        ...(result.data?.tours || [])
      ]);
      setCities((previous) => [
        ...previous.filter(
          (item) => !result.data?.cities?.some((c) => c.id === item.id)
        ),
        ...(result.data?.cities || [])
      ]);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không tìm được tour.");
    }
  };
  const items = () => lines.map(({ key: _key, ...item }) => item);
  const subtotal = lines.reduce((sum, line) => {
    const selected = tours.find((item) => item.id === line.tourId);
    const tour = selected?.managedDepartures
      ? selected.departures?.find((item) => item.id === line.departureId)
      : selected;
    return (
      sum +
      (tour
        ? line.quantityAdult * tour.priceNewAdult +
          line.quantityChildren * tour.priceNewChildren +
          line.quantityBaby * tour.priceNewBaby
        : 0)
    );
  }, 0);
  const checkCoupon = async () => {
    setError("");
    setQuote(null);
    try {
      const result = await api<{ total: number; discount: number }>(
        "/cart/coupon",
        {
          method: "POST",
          body: JSON.stringify({ couponCode: coupon, items: items() })
        }
      );
      if (
        typeof result.total === "number" &&
        typeof result.discount === "number"
      ) {
        setQuote({ total: result.total, discount: result.discount });
      }
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không kiểm tra được mã."
      );
    }
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || created) {
      return;
    }
    setBusy(true);
    setError("");
    const payload = JSON.stringify({
      fullName,
      phone,
      email,
      reminderOptIn,
      note,
      paymentMethod: method,
      couponCode: coupon.trim(),
      items: items()
    });
    if (!pending.current || pending.current.payload !== payload) {
      pending.current = { payload, id: requestKey() };
    }
    try {
      const result = await api<{ id: string }>("/admin/phone-order/create", {
        method: "POST",
        body: JSON.stringify({
          ...JSON.parse(payload),
          requestId: pending.current.id
        })
      });
      if (result.data?.id && result.orderCode && result.phone) {
        setCreated({
          id: result.data.id,
          code: result.orderCode,
          phone: result.phone
        });
      } else {
        throw new Error("Chưa nhận được mã đơn hàng.");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không thể tạo đơn.");
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div className="phone-order-form">
        <p
          className="success"
          role="status"
        >
          Đã tạo đơn {created.code}.
        </p>
        <PhoneOrderPaymentLink
          order={{
            ...created,
            paymentMethod: method,
            paymentStatus: "unpaid",
            status: "initial"
          }}
        />
        <Link href={`/admin/phone-order/edit/${created.id}`}>
          Xem và cập nhật đơn
        </Link>
        <Link href="/admin/phone-order/list">Về danh sách tổng đài</Link>
      </div>
    );
  }

  return (
    <form
      className="phone-order-form"
      onSubmit={submit}
    >
      <section className="panel">
        <h2>Thông tin khách hàng</h2>
        <div className="phone-order-grid">
          <label>
            Họ tên
            <input
              required
              minLength={2}
              maxLength={80}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            />
          </label>
          <label>
            Số điện thoại
            <input
              required
              pattern="0[0-9]{9}"
              title="Nhập 10 chữ số bắt đầu bằng 0"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </label>
          <label>
            Email nhận xác nhận
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={reminderOptIn}
              onChange={(event) => setReminderOptIn(event.target.checked)}
            />
            Khách đồng ý nhận email nhắc lịch
          </label>
          <label>
            Ghi chú cuộc gọi
            <textarea
              maxLength={2000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
        </div>
      </section>
      <section className="panel">
        <h2>Chọn tour và hành khách</h2>
        <div className="phone-order-search">
          <input
            placeholder="Tìm tên tour..."
            aria-label="Tìm tên tour"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void search();
              }
            }}
          />
          <button
            type="button"
            onClick={search}
          >
            Tìm tour
          </button>
        </div>
        {lines.map((line, index) => {
          const selected = tours.find((item) => item.id === line.tourId);
          const inventory = selected?.managedDepartures
            ? selected.departures?.find((item) => item.id === line.departureId)
            : selected;
          return (
            <fieldset
              className="phone-order-line"
              key={line.key}
            >
              <legend>Tour {index + 1}</legend>
              <div className="phone-order-grid">
                <label>
                  Tour
                  <select
                    required
                    value={line.tourId}
                    onChange={(event) =>
                      changeLine(line.key, {
                        tourId: event.target.value,
                        departureId: undefined,
                        locationFrom: ""
                      })
                    }
                  >
                    <option value="">Chọn tour</option>
                    {tours.map((tour) => (
                      <option
                        key={tour.id}
                        value={tour.id}
                      >
                        {tour.name} · {date(tour.departureDate)}
                      </option>
                    ))}
                  </select>
                </label>
                {selected?.managedDepartures && (
                  <label>
                    Lịch khởi hành
                    <select
                      required
                      value={line.departureId || ""}
                      onChange={(event) =>
                        changeLine(line.key, {
                          departureId: event.target.value
                        })
                      }
                    >
                      <option value="">Chọn lịch</option>
                      {selected.departures?.map((item) => (
                        <option
                          key={item.id}
                          value={item.id}
                        >
                          {date(item.departureDate)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Điểm khởi hành
                  <select
                    required
                    value={line.locationFrom}
                    onChange={(event) =>
                      changeLine(line.key, { locationFrom: event.target.value })
                    }
                  >
                    <option value="">Chọn điểm</option>
                    {(selected?.locations || []).map((id) => (
                      <option
                        key={id}
                        value={id}
                      >
                        {cities.find((city) => city.id === id)?.name || id}
                      </option>
                    ))}
                  </select>
                </label>
                {(
                  [
                    [
                      "quantityAdult",
                      "Người lớn",
                      "stockAdult",
                      "priceNewAdult"
                    ],
                    [
                      "quantityChildren",
                      "Trẻ em",
                      "stockChildren",
                      "priceNewChildren"
                    ],
                    ["quantityBaby", "Em bé", "stockBaby", "priceNewBaby"]
                  ] as const
                ).map(([field, label, stock, price]) => (
                  <label key={field}>
                    {label}{" "}
                    {inventory
                      ? `· ${money(inventory[price])} · còn ${inventory[stock]}`
                      : ""}
                    <input
                      type="number"
                      required
                      min={0}
                      max={Math.min(1000, inventory?.[stock] || 0)}
                      value={line[field]}
                      onChange={(event) =>
                        changeLine(line.key, {
                          [field]: Number(event.target.value)
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              {lines.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setLines((previous) =>
                      previous.filter((item) => item.key !== line.key)
                    );
                    setQuote(null);
                  }}
                >
                  Xóa dòng
                </button>
              )}
            </fieldset>
          );
        })}
        <button
          type="button"
          onClick={() =>
            setLines((previous) => [...previous, newLine(nextKey.current++)])
          }
        >
          Thêm tour
        </button>
      </section>
      <section className="panel">
        <h2>Thanh toán</h2>
        <div className="phone-order-grid">
          <label>
            Phương thức
            <select
              value={method}
              onChange={(event) =>
                setMethod(event.target.value as PaymentMethod)
              }
            >
              <option value="money">Tiền mặt</option>
              <option value="bank">Chuyển khoản</option>
              <option value="vnpay">VNPay</option>
              <option value="zalopay">ZaloPay</option>
            </select>
          </label>
          <label>
            Mã giảm giá
            <input
              maxLength={40}
              value={coupon}
              onChange={(event) => {
                setCoupon(event.target.value);
                setQuote(null);
              }}
            />
          </label>
        </div>
        <button
          type="button"
          disabled={!coupon.trim()}
          onClick={checkCoupon}
        >
          Kiểm tra mã
        </button>
        <p>Tạm tính · {money(subtotal)}</p>
        {quote && <p>Giảm · {money(quote.discount)}</p>}
        <strong>Tổng dự kiến · {money(quote?.total ?? subtotal)}</strong>
        <p>Giá và số chỗ được xác nhận lại khi tạo đơn.</p>
      </section>
      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}
      <button
        className="btn btn-primary"
        type="submit"
        disabled={busy}
      >
        {busy ? "Đang tạo đơn…" : "Xác nhận đặt tour"}
      </button>
      <Link href="/admin/phone-order/list">Quay lại danh sách</Link>
    </form>
  );
}
