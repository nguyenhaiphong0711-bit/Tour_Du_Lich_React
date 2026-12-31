"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { money } from "./tours";
import TravelCenter from "./travel-center";
import { CustomerComplaints } from "./complaint-center";
import ReviewPreference from "./review-preference";
import GuideFeedbackCenter from "./guide-feedback-center";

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
  percent: number;
  maxDiscount: number;
  expiresAt: string;
  usedOrderId: string;
  reservedOrderId?: string;
};

type CampaignCoupon = {
  id: string;
  code: string;
  percent: number;
  minTotal: number;
  maxDiscount: number;
  claimLimit: number;
  claimedCount: number;
  expiresAt: string;
  claimedAt: string | null;
  claimOpen: boolean;
  claimed: boolean;
  canClaim: boolean;
  canUse: boolean;
  status: string;
};

type CampaignCouponEvent = {
  id: string;
  type: "claimed" | "reserved" | "used" | "released" | "updated";
  couponCode: string;
  orderCode: string;
  amount: number;
  status: string;
  occurredAt: string;
};

type RewardActivity = {
  id: string;
  type: "earned" | "redeemed";
  points: number;
  title: string;
  reference: string;
  createdAt: string;
};

type TierBenefit = {
  key: string;
  label: string;
  financial: boolean;
  active: boolean;
};

type LoyaltyTier = {
  key: "member" | "silver" | "gold" | "platinum" | "diamond";
  name: string;
  minSpend: number;
  multiplier: number;
  benefits: TierBenefit[];
};

type LoyaltyTierSnapshot = {
  spend: number;
  current: LoyaltyTier;
  next: LoyaltyTier | null;
  remaining: number;
  progressPercent: number;
  history: {
    fromKey: string;
    toKey: string;
    spend: number;
    source: string;
    changedAt: string;
  }[];
};

type RewardPolicy = {
  active: boolean;
  pointsPerVnd: number;
  redemptionPoints: number;
  voucherPercent: number;
  voucherMaxDiscount: number;
  voucherValidityDays: number;
  tiers: LoyaltyTier[];
};
type WaitlistItem = {
  id: string;
  tourName: string;
  departureDate: string | null;
  partySize: number;
  status: string;
  contactedAt: string | null;
  bookedAt: string | null;
  offeredAt: string | null;
  offerExpiresAt: string | null;
  offerUnitPrice: number;
  resultOrderId: string;
  version: number;
  createdAt: string;
};

const defaultRewardPolicy: RewardPolicy = {
  active: true,
  pointsPerVnd: 10000,
  redemptionPoints: 100,
  voucherPercent: 5,
  voucherMaxDiscount: 500000,
  voucherValidityDays: 30,
  tiers: [
    { key: "member", name: "Member", minSpend: 0, multiplier: 1, benefits: [] },
    {
      key: "silver",
      name: "Silver",
      minSpend: 10000000,
      multiplier: 1.2,
      benefits: []
    },
    {
      key: "gold",
      name: "Gold",
      minSpend: 30000000,
      multiplier: 1.5,
      benefits: []
    },
    {
      key: "platinum",
      name: "Platinum",
      minSpend: 70000000,
      multiplier: 2,
      benefits: []
    },
    {
      key: "diamond",
      name: "Diamond",
      minSpend: 150000000,
      multiplier: 2.5,
      benefits: []
    }
  ]
};

type Account = {
  profile: Profile;
  balance: { earned: number; spent: number; available: number };
  orders: Order[];
  orderCount: number;
  vouchers: Voucher[];
  campaignCoupons: CampaignCoupon[];
  campaignCouponHistory: CampaignCouponEvent[];
  rewardHistory: RewardActivity[];
  waitlists: WaitlistItem[];
  loyaltyTier?: LoyaltyTierSnapshot;
  rewardPolicy?: RewardPolicy;
};

export type AccountSection =
  | "overview"
  | "profile"
  | "orders"
  | "payments"
  | "rewards"
  | "requests"
  | "waitlist"
  | "guide-reviews"
  | "tickets"
  | "notifications"
  | "support";

const accountSections: {
  id: AccountSection;
  label: string;
  description: string;
}[] = [
  {
    id: "overview",
    label: "Tổng quan",
    description: "Tóm tắt đơn đặt tour, điểm thưởng và lối tắt đến các tác vụ."
  },
  {
    id: "profile",
    label: "Thông tin cá nhân",
    description: "Cập nhật tên và số điện thoại dùng khi đặt tour."
  },
  {
    id: "orders",
    label: "Đơn đặt tour",
    description: "Theo dõi trạng thái thanh toán và các đơn đã đặt."
  },
  {
    id: "payments",
    label: "Thanh toán",
    description: "Xem lịch sử giao dịch và mở biên nhận cho khoản đã xác nhận."
  },
  {
    id: "rewards",
    label: "Điểm và voucher",
    description: "Kiểm tra điểm tích lũy, điểm đã dùng và voucher."
  },
  {
    id: "requests",
    label: "Yêu cầu chuyến đi",
    description: "Gửi yêu cầu hủy, đổi lịch hoặc nhận báo giá tour riêng."
  },
  {
    id: "waitlist",
    label: "Danh sách chờ",
    description:
      "Theo dõi lịch tour đang chờ chỗ và hủy yêu cầu khi không còn cần."
  },
  {
    id: "guide-reviews",
    label: "Đánh giá hướng dẫn viên",
    description: "Gửi và cập nhật phản hồi sau chuyến đi đã hoàn thành."
  },
  {
    id: "tickets",
    label: "Vé điện tử",
    description: "Tải vé PDF cho những đơn đã thanh toán."
  },
  {
    id: "notifications",
    label: "Thông báo",
    description: "Xem cập nhật từ bộ phận điều hành tour."
  },
  {
    id: "support",
    label: "Chăm sóc và hỗ trợ",
    description: "Quản lý lời mời đánh giá và gửi yêu cầu hỗ trợ."
  }
];

const sectionTitle = (section: AccountSection) =>
  accountSections.find((item) => item.id === section)?.label || "Tổng quan";

const accountInitial = (name: string) =>
  name.trim().charAt(0).toLocaleUpperCase("vi-VN") || "K";

const tierChangeSourceText = (source: string) => {
  const labels: Record<string, string> = {
    order_completed: "Đơn tour hoàn tất",
    order_cancelled: "Đơn tour bị hủy",
    refund_completed: "Khoản hoàn tiền hoàn tất",
    customer_profile: "Cập nhật hồ sơ khách hàng"
  };
  return labels[source] || "Hệ thống xét lại hạng";
};

function AccountOverview({ account }: { account: Account }) {
  const availableVouchers = account.vouchers.filter(
    (voucher) =>
      !voucher.usedOrderId &&
      !voucher.reservedOrderId &&
      new Date(voucher.expiresAt).getTime() > Date.now()
  ).length;

  return (
    <div className="customer-account-overview">
      <div className="customer-account-stats">
        <Link
          className="customer-account-stat"
          href="/account/orders"
        >
          <span>Đơn đặt tour</span>
          <strong>{account.orderCount}</strong>
          <small>Xem lịch sử đơn hàng</small>
        </Link>
        <Link
          className="customer-account-stat"
          href="/account/rewards"
        >
          <span>Điểm hiện có</span>
          <strong>{account.balance.available}</strong>
          <small>{availableVouchers} voucher chưa sử dụng</small>
        </Link>
        <Link
          className="customer-account-stat"
          href="/account/requests"
        >
          <span>Hỗ trợ chuyến đi</span>
          <strong className="customer-account-stat-symbol">›</strong>
          <small>Hủy, đổi lịch hoặc hỏi báo giá</small>
        </Link>
      </div>

      <section className="customer-account-card">
        <div className="customer-account-card-heading">
          <div>
            <h3>Đơn gần đây</h3>
            <p>Những chuyến đi bạn đã đặt gần đây.</p>
          </div>
          <Link href="/account/orders">Xem tất cả</Link>
        </div>
        {!account.orders.length ? (
          <p className="customer-account-empty">
            Bạn chưa có đơn đặt tour nào.
          </p>
        ) : (
          account.orders.slice(0, 3).map((order) => (
            <article
              className="customer-account-order-row"
              key={order.id}
            >
              <div>
                <strong>{order.code}</strong>
                <p>{order.items.map((item) => item.name).join(" · ")}</p>
              </div>
              <div className="customer-account-order-total">
                <strong>{money(order.total)}</strong>
                <span>{order.paymentStatus}</span>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

export default function CustomerAccount({
  section = "overview"
}: {
  section?: AccountSection;
}) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [account, setAccount] = useState<Account | null>(null);
  const [accountLoading, setAccountLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [purpose, setPurpose] = useState<"signin" | "signup">(() =>
    searchParams.get("mode") === "signup" ? "signup" : "signin"
  );
  const [returnTo, setReturnTo] = useState(() => {
    const requestedReturn =
      searchParams.get("returnTo") || pathname || "/account";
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
    const requestedReturn =
      searchParams.get("returnTo") || pathname || "/account";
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
  }, [searchParams, pathname]);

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
    let mounted = true;
    void load()
      .catch((loadError) => {
        if (!(loadError instanceof ApiError) || loadError.status !== 401) {
          setError(loadError.message);
        }
      })
      .finally(() => {
        if (mounted) setAccountLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Không thể xử lý yêu cầu."
      );
    } finally {
      setBusy(false);
    }
  };

  const post = (path: string, body: unknown = {}) =>
    api("/customer/" + path, {
      method: "POST",
      body: JSON.stringify(body)
    });

  const submitAuth = (event: FormEvent<HTMLFormElement>) => {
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
        return;
      }

      await post("verify", { email, code, purpose });
      await load();
      setCode("");
      setSent(false);
      router.replace(returnTo);
    });
  };

  const logout = () =>
    void run(async () => {
      await post("logout");
      setAccount(null);
      window.dispatchEvent(
        new CustomEvent("customer-auth-changed", {
          detail: { fullName: "" }
        })
      );
    });

  const saveProfile = (event: FormEvent<HTMLFormElement>) => {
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
      setNotice("Đã lưu thông tin cá nhân.");
    });
  };

  const rewardPolicy = account?.rewardPolicy || defaultRewardPolicy;

  const loadMoreOrders = () =>
    void run(async () => {
      const result = await api<{
        orders: Order[];
        orderCount: number;
        page: number;
      }>("/customer/orders?page=" + (orderPage + 1));
      if (!result.data) return;

      const next = result.data;
      setAccount((previous) =>
        previous
          ? {
              ...previous,
              orders: [
                ...previous.orders,
                ...next.orders.filter(
                  (order) =>
                    !previous.orders.some((current) => current.id === order.id)
                )
              ],
              orderCount: next.orderCount
            }
          : previous
      );
      setOrderPage(next.page);
    });

  return (
    <section className="business-page customer-account-page">
      <header className="customer-account-page-heading">
        <div>
          <span className="customer-account-eyebrow">KHU VỰC KHÁCH HÀNG</span>
          <h1>
            {accountLoading
              ? "Đang tải tài khoản..."
              : account
                ? "Tài khoản của bạn"
                : "Tài khoản khách hàng"}
          </h1>
          <p>
            {account
              ? "Quản lý thông tin và theo dõi hành trình của bạn."
              : "Đăng nhập hoặc tạo tài khoản để quản lý các chuyến đi."}
          </p>
        </div>
        {account && (
          <div className="customer-account-welcome">
            <span
              className="customer-account-avatar"
              aria-hidden="true"
            >
              {accountInitial(account.profile.fullName)}
            </span>
            <div>
              <strong>Xin chào, {account.profile.fullName}</strong>
              <span>{account.profile.email}</span>
            </div>
          </div>
        )}
      </header>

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

      {accountLoading ? (
        <div
          className="customer-account-loading"
          role="status"
          aria-live="polite"
        >
          <span
            className="customer-account-loading-indicator"
            aria-hidden="true"
          />
          <strong>Đang kiểm tra tài khoản</strong>
          <p>Vui lòng đợi trong giây lát.</p>
        </div>
      ) : !account ? (
        <section className="customer-auth-layout">
          <form
            className="customer-auth-card"
            onSubmit={submitAuth}
          >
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
                  setNotice("");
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
                  setNotice("");
                }}
              >
                Tạo tài khoản
              </button>
            </div>

            <div className="customer-account-section-heading">
              <h2>
                {purpose === "signup" ? "Tạo tài khoản mới" : "Đăng nhập"}
              </h2>
              <p>
                {purpose === "signup"
                  ? "Nhập thông tin và xác nhận email bằng mã OTP 6 số."
                  : "Nhận mã OTP 6 số qua email để đăng nhập an toàn."}
              </p>
            </div>

            <div className="customer-auth-fields">
              {purpose === "signup" && !sent && (
                <>
                  <label>
                    Họ tên
                    <input
                      required
                      minLength={2}
                      maxLength={80}
                      autoComplete="name"
                      value={profile.fullName}
                      onChange={(event) =>
                        setProfile({ ...profile, fullName: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    Điện thoại{" "}
                    <span className="customer-account-optional">
                      (không bắt buộc)
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="0[0-9]{9}"
                      autoComplete="tel"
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
                  autoComplete="email"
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
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                  />
                </label>
              )}
            </div>

            <button
              className="btn btn-primary customer-auth-submit"
              disabled={busy}
            >
              {busy
                ? "Đang xử lý..."
                : sent
                  ? purpose === "signup"
                    ? "Xác nhận và tạo tài khoản"
                    : "Xác nhận đăng nhập"
                  : purpose === "signup"
                    ? "Gửi mã OTP đăng ký"
                    : "Gửi mã OTP đăng nhập"}
            </button>
            {sent && (
              <button
                className="customer-auth-resend"
                type="button"
                onClick={() => {
                  setSent(false);
                  setCode("");
                  setNotice("");
                }}
              >
                Đổi email hoặc gửi mã mới
              </button>
            )}
          </form>

          <aside className="customer-auth-benefits">
            <h2>Một tài khoản cho mọi chuyến đi</h2>
            <p>
              Lưu thông tin đặt tour, theo dõi thanh toán và nhận hỗ trợ thuận
              tiện.
            </p>
            <ul>
              <li>Theo dõi trạng thái và lịch sử đơn đặt tour.</li>
              <li>Nhận vé điện tử và cập nhật từ điều hành.</li>
              <li>Gửi yêu cầu đổi lịch, hủy tour hoặc tư vấn riêng.</li>
              <li>Tích điểm sau khi đơn hoàn thành và thanh toán đủ.</li>
            </ul>
          </aside>
        </section>
      ) : (
        <div className="customer-account-layout">
          <aside className="customer-account-sidebar">
            <div className="customer-account-sidebar-title">
              QUẢN LÝ TÀI KHOẢN
            </div>
            <nav
              aria-label="Các mục tài khoản"
              className="customer-account-nav"
            >
              {accountSections.map((item) => (
                <Link
                  key={item.id}
                  href={
                    item.id === "overview" ? "/account" : "/account/" + item.id
                  }
                  aria-current={section === item.id ? "page" : undefined}
                  className={section === item.id ? "active" : ""}
                >
                  <span>{item.label}</span>
                  <span aria-hidden="true">›</span>
                </Link>
              ))}
            </nav>
            <button
              className="customer-account-logout"
              type="button"
              disabled={busy}
              onClick={logout}
            >
              Đăng xuất
            </button>
          </aside>

          <div className="customer-account-main">
            <header className="customer-account-section-heading">
              <div>
                <span className="customer-account-eyebrow">
                  TÀI KHOẢN CỦA TÔI
                </span>
                <h2>{sectionTitle(section)}</h2>
                <p>
                  {
                    accountSections.find((item) => item.id === section)
                      ?.description
                  }
                </p>
              </div>
            </header>

            {section === "overview" && <AccountOverview account={account} />}

            {section === "profile" && (
              <form
                className="customer-account-card customer-account-profile-form"
                onSubmit={saveProfile}
              >
                <div className="customer-account-card-heading">
                  <div>
                    <h3>Thông tin cá nhân</h3>
                    <p>Email đăng nhập: {account.profile.email}</p>
                  </div>
                </div>
                <div className="customer-account-form-grid">
                  <label>
                    Họ tên
                    <input
                      required
                      minLength={2}
                      maxLength={80}
                      autoComplete="name"
                      value={profile.fullName}
                      onChange={(event) =>
                        setProfile({ ...profile, fullName: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    Điện thoại
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="0[0-9]{9}"
                      autoComplete="tel"
                      value={profile.phone}
                      onChange={(event) =>
                        setProfile({ ...profile, phone: event.target.value })
                      }
                    />
                  </label>
                </div>
                <button
                  className="btn btn-primary"
                  disabled={busy}
                >
                  {busy ? "Đang lưu..." : "Lưu thay đổi"}
                </button>
              </form>
            )}

            {section === "orders" && (
              <section className="customer-account-card">
                <div className="customer-account-card-heading">
                  <div>
                    <h3>Lịch sử đặt tour</h3>
                    <p>{account.orderCount} đơn đặt tour</p>
                  </div>
                </div>
                {!account.orders.length ? (
                  <p className="customer-account-empty">
                    Bạn chưa có đơn đặt tour nào.
                  </p>
                ) : (
                  account.orders.map((order) => (
                    <article
                      className="customer-account-order-row"
                      key={order.id}
                    >
                      <div>
                        <strong>{order.code}</strong>
                        <p>
                          {order.items.map((item) => item.name).join(" · ")}
                        </p>
                      </div>
                      <div className="customer-account-order-total">
                        <strong>{money(order.total)}</strong>
                        <span>
                          {order.status} · {order.paymentStatus}
                        </span>
                      </div>
                    </article>
                  ))
                )}
                {account.orders.length < account.orderCount && (
                  <button
                    className="customer-account-secondary-button"
                    type="button"
                    disabled={busy}
                    onClick={loadMoreOrders}
                  >
                    Xem thêm đơn
                  </button>
                )}
              </section>
            )}

            {section === "payments" && (
              <TravelCenter
                orders={account.orders}
                view="payments"
              />
            )}

            {section === "rewards" && (
              <div className="customer-account-rewards">
                {account.loyaltyTier && (
                  <section className="customer-account-tier-card">
                    <div className="customer-account-tier-heading">
                      <div>
                        <span>HẠNG KHÁCH HÀNG THÂN THIẾT</span>
                        <h3>{account.loyaltyTier.current.name}</h3>
                        <p>
                          Chi tiêu hợp lệ: {money(account.loyaltyTier.spend)}
                        </p>
                      </div>
                      <strong>
                        Hệ số tích điểm x
                        {account.loyaltyTier.current.multiplier}
                      </strong>
                    </div>
                    {account.loyaltyTier.next ? (
                      <>
                        <div
                          className="customer-account-tier-progress"
                          role="progressbar"
                          aria-label="Tiến độ lên hạng"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={account.loyaltyTier.progressPercent}
                        >
                          <span
                            style={{
                              width: `${account.loyaltyTier.progressPercent}%`
                            }}
                          />
                        </div>
                        <p className="customer-account-tier-next">
                          Còn {money(account.loyaltyTier.remaining)} để lên hạng{" "}
                          {account.loyaltyTier.next.name}
                        </p>
                      </>
                    ) : (
                      <p className="customer-account-tier-next">
                        Bạn đang ở hạng cao nhất.
                      </p>
                    )}
                    <div className="customer-account-tier-benefits">
                      <strong>Quyền lợi hạng hiện tại</strong>
                      {!account.loyaltyTier.current.benefits.length ? (
                        <p>Chưa có quyền lợi bổ sung được cấu hình.</p>
                      ) : (
                        account.loyaltyTier.current.benefits.map((benefit) => (
                          <div
                            className="customer-account-tier-benefit"
                            key={benefit.key}
                          >
                            <span>{benefit.label}</span>
                            <small>
                              {benefit.active
                                ? "Đã công bố"
                                : benefit.financial
                                  ? "Chưa kích hoạt"
                                  : "Chưa công bố"}
                            </small>
                          </div>
                        ))
                      )}
                    </div>
                    {!!account.loyaltyTier.history.length && (
                      <div className="customer-account-tier-history">
                        <strong>Lịch sử thay đổi hạng</strong>
                        {account.loyaltyTier.history.map((change, index) => {
                          const fromName =
                            rewardPolicy.tiers.find(
                              (tier) => tier.key === change.fromKey
                            )?.name || change.fromKey;
                          const toName =
                            rewardPolicy.tiers.find(
                              (tier) => tier.key === change.toKey
                            )?.name || change.toKey;
                          return (
                            <p key={change.changedAt + index}>
                              {fromName} → {toName} · {money(change.spend)} ·{" "}
                              {tierChangeSourceText(change.source)} ·{" "}
                              {new Date(change.changedAt).toLocaleDateString(
                                "vi-VN"
                              )}
                            </p>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}
                <div className="customer-account-stats">
                  <article className="customer-account-stat">
                    <span>Điểm hiện có</span>
                    <strong>{account.balance.available}</strong>
                    <small>
                      {rewardPolicy.active
                        ? `Cần ${rewardPolicy.redemptionPoints} điểm để đổi voucher`
                        : "Chương trình đang tạm dừng"}
                    </small>
                  </article>
                  <article className="customer-account-stat">
                    <span>Tổng điểm tích lũy</span>
                    <strong>{account.balance.earned}</strong>
                    <small>
                      Đơn hoàn tất tích 1 điểm /{" "}
                      {money(rewardPolicy.pointsPerVnd)}
                    </small>
                  </article>
                  <article className="customer-account-stat">
                    <span>Điểm đã sử dụng</span>
                    <strong>{account.balance.spent}</strong>
                    <small>Điểm đã đổi lấy ưu đãi</small>
                  </article>
                </div>
                <section className="customer-account-reward-policy">
                  <div className="customer-account-reward-policy-copy">
                    <strong>
                      {rewardPolicy.active
                        ? "Chương trình điểm thưởng đang hoạt động"
                        : "Chương trình điểm thưởng đang tạm dừng"}
                    </strong>
                    <p>
                      Đơn đã thanh toán và hoàn tất được tích 1 điểm cho mỗi{" "}
                      {money(rewardPolicy.pointsPerVnd)}. Đổi{" "}
                      {rewardPolicy.redemptionPoints} điểm lấy voucher giảm{" "}
                      {rewardPolicy.voucherPercent}%, tối đa{" "}
                      {money(rewardPolicy.voucherMaxDiscount)}, hiệu lực{" "}
                      {rewardPolicy.voucherValidityDays} ngày.
                    </p>
                  </div>
                  <span
                    className={
                      rewardPolicy.active
                        ? "customer-account-reward-indicator is-active"
                        : "customer-account-reward-indicator"
                    }
                  >
                    {rewardPolicy.active ? "Đang mở" : "Tạm dừng"}
                  </span>
                </section>
                <section className="customer-account-card">
                  <div className="customer-account-card-heading">
                    <div>
                      <h3>Voucher của bạn</h3>
                      <p>Kiểm tra mã và tình trạng sử dụng.</p>
                    </div>
                    <button
                      className="btn btn-primary"
                      type="button"
                      disabled={
                        busy ||
                        !rewardPolicy.active ||
                        account.balance.available <
                          rewardPolicy.redemptionPoints
                      }
                      onClick={() =>
                        void run(async () => {
                          await post("voucher");
                          await load();
                          setNotice(
                            `Đã đổi ${rewardPolicy.redemptionPoints} điểm lấy voucher ${rewardPolicy.voucherPercent}%.`
                          );
                        })
                      }
                    >
                      Đổi {rewardPolicy.redemptionPoints} điểm lấy voucher{" "}
                      {rewardPolicy.voucherPercent}%
                    </button>
                  </div>
                  {!rewardPolicy.active ? (
                    <p className="customer-account-empty">
                      Chương trình đang tạm dừng; điểm hiện có vẫn được giữ.
                    </p>
                  ) : account.balance.available <
                    rewardPolicy.redemptionPoints ? (
                    <p className="customer-account-empty">
                      Bạn cần thêm{" "}
                      {rewardPolicy.redemptionPoints -
                        account.balance.available}{" "}
                      điểm để đổi voucher.
                    </p>
                  ) : null}
                  {!account.vouchers.length ? (
                    <p className="customer-account-empty">
                      Bạn chưa có voucher.
                    </p>
                  ) : (
                    account.vouchers.map((voucher) => (
                      <article
                        className="customer-account-order-row"
                        key={voucher.id}
                      >
                        <div>
                          <strong>{voucher.code}</strong>
                          <p>
                            {voucher.usedOrderId
                              ? "Đã sử dụng"
                              : voucher.reservedOrderId
                                ? "Đang giữ cho đơn chờ thanh toán"
                                : new Date(voucher.expiresAt).getTime() <=
                                    Date.now()
                                  ? "Đã hết hạn"
                                  : "Còn hiệu lực"}
                          </p>
                          <small>
                            Giảm {voucher.percent}% · tối đa{" "}
                            {money(voucher.maxDiscount)}
                          </small>
                        </div>
                        <span>Hạn dùng: {voucher.expiresAt.slice(0, 10)}</span>
                      </article>
                    ))
                  )}
                </section>
                <section className="customer-account-card">
                  <div className="customer-account-card-heading">
                    <div>
                      <h3>Voucher chiến dịch</h3>
                      <p>Lưu ưu đãi do chương trình khuyến mại phát hành.</p>
                    </div>
                  </div>
                  {!account.campaignCoupons.length ? (
                    <p className="customer-account-empty">
                      Hiện chưa có voucher chiến dịch nào được mở.
                    </p>
                  ) : (
                    account.campaignCoupons.map((coupon) => (
                      <article
                        className="customer-account-order-row"
                        key={coupon.id}
                      >
                        <div>
                          <strong>
                            {coupon.code} · giảm {coupon.percent}%
                          </strong>
                          <p>
                            {coupon.claimed
                              ? coupon.status === "expired"
                                ? "Đã lưu · hết hạn"
                                : coupon.status === "paused"
                                  ? "Đã lưu · chương trình đang tạm dừng"
                                  : coupon.status === "used"
                                    ? "Đã đạt giới hạn sử dụng của tài khoản"
                                    : "Đã lưu vào tài khoản"
                              : coupon.status === "sold_out"
                                ? "Đã hết lượt nhận hoặc lượt dùng"
                                : "Đang mở nhận"}
                          </p>
                          <small>
                            Đơn tối thiểu {money(coupon.minTotal)} · giảm tối đa{" "}
                            {money(coupon.maxDiscount)}
                          </small>
                        </div>
                        <div>
                          {coupon.canClaim && (
                            <button
                              className="btn btn-primary"
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void run(async () => {
                                  await post(
                                    "campaign-coupons/" + coupon.id + "/claim"
                                  );
                                  await load();
                                  setNotice(
                                    "Đã lưu voucher " +
                                      coupon.code +
                                      " vào tài khoản."
                                  );
                                })
                              }
                            >
                              Lưu voucher
                            </button>
                          )}
                          {coupon.canUse && (
                            <Link
                              className="btn btn-outline"
                              href={
                                "/cart?coupon=" +
                                encodeURIComponent(coupon.code)
                              }
                            >
                              Dùng mã
                            </Link>
                          )}
                          <span>
                            {coupon.claimLimit
                              ? "Đã lưu " +
                                coupon.claimedCount +
                                "/" +
                                coupon.claimLimit
                              : "Lượt nhận không giới hạn"}
                          </span>
                        </div>
                      </article>
                    ))
                  )}
                </section>
                <section className="customer-account-card">
                  <div className="customer-account-card-heading">
                    <div>
                      <h3>Lịch sử voucher</h3>
                      <p>
                        Theo dõi lúc lưu mã, đơn đang giữ, lượt đã dùng và lượt
                        được hoàn.
                      </p>
                    </div>
                  </div>
                  {!account.campaignCouponHistory.length ? (
                    <p className="customer-account-empty">
                      Chưa có hoạt động voucher chiến dịch.
                    </p>
                  ) : (
                    account.campaignCouponHistory.map((event) => (
                      <article
                        className="customer-account-order-row"
                        key={event.id}
                      >
                        <div>
                          <strong>{event.couponCode}</strong>
                          <p>{event.status}</p>
                          {event.orderCode && (
                            <small>
                              Đơn {event.orderCode}
                              {event.amount > 0
                                ? " · giảm " + money(event.amount)
                                : ""}
                            </small>
                          )}
                        </div>
                        <time dateTime={event.occurredAt}>
                          {new Date(event.occurredAt).toLocaleString("vi-VN")}
                        </time>
                      </article>
                    ))
                  )}
                </section>
                <section className="customer-account-card">
                  <div className="customer-account-card-heading">
                    <div>
                      <h3>Lịch sử điểm</h3>
                      <p>
                        Điểm được cộng sau khi chuyến đi hoàn thành và thanh
                        toán đủ.
                      </p>
                    </div>
                  </div>
                  {!account.rewardHistory.length ? (
                    <p className="customer-account-empty">
                      Chưa có giao dịch điểm thưởng.
                    </p>
                  ) : (
                    account.rewardHistory.map((activity) => (
                      <article
                        className="customer-account-order-row customer-account-reward-row"
                        key={activity.id}
                      >
                        <div>
                          <strong>{activity.title}</strong>
                          <p>
                            {new Date(activity.createdAt).toLocaleDateString(
                              "vi-VN"
                            )}
                          </p>
                        </div>
                        <strong
                          className={
                            activity.points > 0 ? "is-earned" : "is-redeemed"
                          }
                        >
                          {activity.points > 0 ? "+" : ""}
                          {activity.points} điểm
                        </strong>
                      </article>
                    ))
                  )}
                </section>
              </div>
            )}

            {section === "requests" && (
              <TravelCenter
                orders={account.orders}
                view="requests"
              />
            )}
            {section === "waitlist" && (
              <section className="customer-account-card customer-waitlist-list">
                <div className="customer-account-card-heading">
                  <div>
                    <h3>Lịch tour đang theo dõi</h3>
                    <p>
                      Bộ phận điều hành sẽ gửi thông báo vào tài khoản khi cập
                      nhật trạng thái.
                    </p>
                  </div>
                </div>
                {account.waitlists.length === 0 ? (
                  <p>Bạn chưa đăng ký chờ chỗ tour nào.</p>
                ) : (
                  <div>
                    {account.waitlists.map((item) => (
                      <article
                        className="customer-waitlist-card"
                        key={item.id}
                      >
                        <div>
                          <strong>{item.tourName}</strong>
                          <span>
                            Khởi hành:{" "}
                            {item.departureDate
                              ? new Date(item.departureDate).toLocaleDateString(
                                  "vi-VN",
                                  { timeZone: "Asia/Ho_Chi_Minh" }
                                )
                              : "Chưa chọn lịch"}{" "}
                            · {item.partySize} khách
                          </span>
                          <span>
                            Trạng thái:{" "}
                            {item.status === "waiting"
                              ? "Đang chờ"
                              : item.status === "offered"
                                ? "Đang giữ chỗ"
                                : item.status === "confirming"
                                  ? "Đang xác nhận"
                                  : item.status === "contacted"
                                    ? "Đã liên hệ"
                                    : item.status === "booked"
                                      ? "Đã đặt tour"
                                      : item.status === "cancelled"
                                        ? "Đã hủy"
                                        : "Đã hết hạn"}
                          </span>
                          {item.status === "offered" && item.offerExpiresAt && (
                            <span>
                              Xác nhận trước{" "}
                              {new Date(item.offerExpiresAt).toLocaleString(
                                "vi-VN",
                                {
                                  timeZone: "Asia/Ho_Chi_Minh",
                                  dateStyle: "medium",
                                  timeStyle: "short"
                                }
                              )}
                              {item.offerUnitPrice
                                ? " · " +
                                  new Intl.NumberFormat("vi-VN").format(
                                    item.offerUnitPrice * item.partySize
                                  ) +
                                  " đ"
                                : ""}
                            </span>
                          )}
                        </div>
                        {["waiting", "contacted"].includes(item.status) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await api(
                                  "/customer/waitlist/" + item.id + "/cancel",
                                  {
                                    method: "PATCH",
                                    body: JSON.stringify({
                                      version: item.version
                                    })
                                  }
                                );
                                await load();
                                setNotice("Đã hủy yêu cầu chờ chỗ.");
                              })
                            }
                          >
                            Hủy yêu cầu
                          </button>
                        )}
                        {item.status === "offered" && (
                          <div className="customer-waitlist-actions">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void run(async () => {
                                  const result = await api<{
                                    order: { code: string };
                                  }>(
                                    "/customer/waitlist/" +
                                      item.id +
                                      "/confirm",
                                    {
                                      method: "POST",
                                      body: JSON.stringify({
                                        version: item.version
                                      })
                                    }
                                  );
                                  await load();
                                  setNotice(
                                    "Đã xác nhận chỗ. Mã đơn " +
                                      (result.data?.order.code || "") +
                                      "."
                                  );
                                })
                              }
                            >
                              Xác nhận giữ chỗ
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void run(async () => {
                                  await api(
                                    "/customer/waitlist/" + item.id + "/cancel",
                                    {
                                      method: "PATCH",
                                      body: JSON.stringify({
                                        version: item.version
                                      })
                                    }
                                  );
                                  await load();
                                  setNotice(
                                    "Đã hủy giữ chỗ và chuyển lượt cho khách kế tiếp."
                                  );
                                })
                              }
                            >
                              Hủy giữ chỗ
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
            {section === "guide-reviews" && <GuideFeedbackCenter />}
            {section === "tickets" && (
              <TravelCenter
                orders={account.orders}
                view="tickets"
              />
            )}
            {section === "notifications" && (
              <TravelCenter
                orders={account.orders}
                view="notifications"
              />
            )}
            {section === "support" && (
              <div className="customer-account-support">
                <ReviewPreference initial={!!account.profile.reviewOptIn} />
                <CustomerComplaints orders={account.orders} />
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
