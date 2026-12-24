"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { money } from "./tours";
import TravelCenter from "./travel-center";
import { CustomerComplaints } from "./complaint-center";
import ReviewPreference from "./review-preference";

type Profile = {
  email: string;
  fullName: string;
  phone: string;
  reviewOptIn?: boolean;
};
type Order = {
  id: string;
  code: string;
  total: number;
  status: string;
  paymentStatus: string;
  items: { name: string; departureDate?: string; departureId?: string }[];
};
type Voucher = {
  id: string;
  code: string;
  expiresAt: string;
  usedOrderId: string;
};
type Account = {
  profile: Profile;
  balance: { earned: number; spent: number; available: number };
  orders: Order[];
  orderCount: number;
  vouchers: Voucher[];
};

export default function CustomerAccount() {
  const searchParams = useSearchParams();
  const [account, setAccount] = useState<Account | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [purpose, setPurpose] = useState<"signin" | "signup">(() =>
    searchParams.get("mode") === "signup" ? "signup" : "signin"
  );
  const [returnTo, setReturnTo] = useState(() => {
    const requestedReturn = searchParams.get("returnTo") || "/account";
    return requestedReturn.startsWith("/") && !requestedReturn.startsWith("//")
      ? requestedReturn
      : "/account";
  });
  const [sent, setSent] = useState(false);
  const [profile, setProfile] = useState({ fullName: "", phone: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [orderPage, setOrderPage] = useState(1);
  const router = useRouter();

  useEffect(() => {
    const nextPurpose =
      searchParams.get("mode") === "signup" ? "signup" : "signin";
    const requestedReturn = searchParams.get("returnTo") || "/account";
    setReturnTo(
      requestedReturn.startsWith("/") && !requestedReturn.startsWith("//")
        ? requestedReturn
        : "/account"
    );
    setPurpose(nextPurpose);
    setSent(false);
    setCode("");
    setError("");
    setNotice("");
  }, [searchParams]);

  const load = async () => {
    const result = await api<Account>("/customer/me");
    if (result.data) {
      setAccount(result.data);
      setOrderPage(1);
      setProfile(result.data.profile);
      window.dispatchEvent(
        new CustomEvent("customer-auth-changed", {
          detail: { fullName: result.data.profile.fullName }
        })
      );
    }
  };

  useEffect(() => {
    void load().catch((error) => {
      if (!(error instanceof ApiError) || error.status !== 401) {
        setError(error.message);
      }
    });
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không thể xử lý.");
    } finally {
      setBusy(false);
    }
  };

  const post = (path: string, body: unknown = {}) =>
    api("/customer/" + path, {
      method: "POST",
      body: JSON.stringify(body)
    });

  const login = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      if (!sent) {
        await post("code", {
          email,
          purpose,
          fullName: profile.fullName,
          phone: profile.phone
        });
        setSent(true);
        setNotice(
          "Đã gửi mã OTP 6 số đến email của bạn. Mã có hiệu lực trong 10 phút."
        );
      } else {
        await post("verify", { email, code, purpose });
        await load();
        setCode("");
        setSent(false);
        router.replace(returnTo);
      }
    });
  };

  return (
    <section className="business-page">
      <h1>Tài khoản khách hàng</h1>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!account ? (
        <>
          <div
            className="account-mode-switch"
            aria-label="Chọn hình thức tài khoản"
          >
            <button
              type="button"
              aria-pressed={purpose === "signin"}
              onClick={() => {
                setPurpose("signin");
                setSent(false);
                setError("");
              }}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              aria-pressed={purpose === "signup"}
              onClick={() => {
                setPurpose("signup");
                setSent(false);
                setError("");
              }}
            >
              Tạo tài khoản
            </button>
          </div>
          <form
            className="panel business-form"
            onSubmit={login}
          >
            <h2>{purpose === "signup" ? "Đăng ký tài khoản" : "Đăng nhập"}</h2>
            <p>
              {purpose === "signup"
                ? "Nhập thông tin và xác nhận email bằng mã OTP 6 số."
                : "Nhận mã OTP 6 số qua email để đăng nhập an toàn."}
            </p>
            {purpose === "signup" && !sent && (
              <>
                <label>
                  Họ tên
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    value={profile.fullName}
                    onChange={(event) =>
                      setProfile({ ...profile, fullName: event.target.value })
                    }
                  />
                </label>
                <label>
                  Điện thoại
                  <input
                    inputMode="numeric"
                    pattern="0[0-9]{9}"
                    value={profile.phone}
                    onChange={(event) =>
                      setProfile({ ...profile, phone: event.target.value })
                    }
                  />
                </label>
              </>
            )}
            <label>
              Email
              <input
                type="email"
                required
                value={email}
                disabled={sent}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            {sent && (
              <label>
                Mã xác minh
                <input
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </label>
            )}
            <button
              className="btn btn-primary"
              disabled={busy}
            >
              {sent
                ? purpose === "signup"
                  ? "Xác nhận và tạo tài khoản"
                  : "Đăng nhập"
                : purpose === "signup"
                  ? "Gửi mã OTP đăng ký"
                  : "Gửi mã OTP đăng nhập"}
            </button>
            {sent && (
              <button
                type="button"
                onClick={() => setSent(false)}
              >
                Đổi thông tin hoặc gửi mã mới
              </button>
            )}
          </form>
        </>
      ) : (
        <>
          <form
            className="panel business-form"
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                await api("/customer/profile", {
                  method: "PATCH",
                  body: JSON.stringify({
                    fullName: profile.fullName,
                    phone: profile.phone
                  })
                });
                await load();
                setNotice("Đã lưu hồ sơ.");
              });
            }}
          >
            <h2>Hồ sơ</h2>
            <p>{account.profile.email}</p>
            <label>
              Họ tên
              <input
                required
                minLength={2}
                value={profile.fullName}
                onChange={(event) =>
                  setProfile({ ...profile, fullName: event.target.value })
                }
              />
            </label>
            <label>
              Điện thoại
              <input
                value={profile.phone}
                onChange={(event) =>
                  setProfile({ ...profile, phone: event.target.value })
                }
              />
            </label>
            <button disabled={busy}>Lưu hồ sơ</button>
            <button
              type="button"
              onClick={() =>
                void run(async () => {
                  await post("logout");
                  setAccount(null);
                  window.dispatchEvent(
                    new CustomEvent("customer-auth-changed", {
                      detail: { fullName: "" }
                    })
                  );
                })
              }
            >
              Đăng xuất
            </button>
          </form>
          <section className="panel">
            <h2>Điểm và voucher</h2>
            <p>
              Còn {account.balance.available} điểm. Mỗi 10.000 đồng đã thanh
              toán được 1 điểm.
            </p>
            <button
              disabled={busy || account.balance.available < 100}
              onClick={() =>
                void run(async () => {
                  await post("voucher");
                  await load();
                  setNotice("Đã đổi 100 điểm lấy voucher.");
                })
              }
            >
              Đổi 100 điểm lấy voucher 5%
            </button>
            {account.vouchers.map((voucher) => (
              <p key={voucher.id}>
                {voucher.code} ·{" "}
                {voucher.usedOrderId
                  ? "Đã dùng"
                  : "Hết hạn " + voucher.expiresAt.slice(0, 10)}
              </p>
            ))}
          </section>
          <ReviewPreference initial={!!account.profile.reviewOptIn} />
          <TravelCenter orders={account.orders} />
          <CustomerComplaints orders={account.orders} />
          <section className="panel">
            <h2>Lịch sử đặt tour</h2>
            {!account.orders.length && <p>Chưa có đơn hàng.</p>}
            {account.orders.map((order) => (
              <article
                key={order.id}
                className="business-row"
              >
                <strong>{order.code}</strong>
                <p>{order.items.map((item) => item.name).join(" · ")}</p>
                <p>
                  {money(order.total)} · {order.status} · {order.paymentStatus}
                </p>
              </article>
            ))}
            {account.orders.length < account.orderCount && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const result = await api<{
                      orders: Order[];
                      orderCount: number;
                      page: number;
                    }>("/customer/orders?page=" + (orderPage + 1));
                    if (result.data) {
                      const next = result.data;
                      setAccount((previous) =>
                        previous
                          ? {
                              ...previous,
                              orders: [
                                ...previous.orders,
                                ...next.orders.filter(
                                  (order) =>
                                    !previous.orders.some(
                                      (item) => item.id === order.id
                                    )
                                )
                              ],
                              orderCount: next.orderCount
                            }
                          : previous
                      );
                      setOrderPage(next.page);
                    }
                  })
                }
              >
                Xem thêm đơn
              </button>
            )}
          </section>
          <Link href="/saved">Tour yêu thích</Link>
        </>
      )}
    </section>
  );
}
