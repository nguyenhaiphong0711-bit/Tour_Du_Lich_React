"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import {
  cartKey,
  cartPayload,
  lineTotal,
  readCart,
  saveCart
} from "@/lib/cart";
import { money } from "@/components/tours";
import type { CartDetail, PageData } from "@/types/api";

interface Quote {
  fingerprint: string;
  discount: number;
  subTotal: number;
  total: number;
}

type RewardPolicy = {
  active: boolean;
  pointsPerVnd: number;
  redemptionPoints: number;
  voucherPercent: number;
  voucherMaxDiscount: number;
  voucherValidityDays: number;
};

type CustomerVoucher = {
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
  expiresAt: string;
  claimed: boolean;
  canClaim: boolean;
  canUse: boolean;
  status: string;
};

type CustomerAccount = {
  vouchers: CustomerVoucher[];
  campaignCoupons: CampaignCoupon[];
};

const defaultRewardPolicy: RewardPolicy = {
  active: true,
  pointsPerVnd: 10000,
  redemptionPoints: 100,
  voucherPercent: 5,
  voucherMaxDiscount: 500000,
  voucherValidityDays: 30
};
const quantities = [
  {
    field: "quantityAdult",
    stock: "stockAdult",
    price: "priceNewAdult",
    label: "Người lớn"
  },
  {
    field: "quantityChildren",
    stock: "stockChildren",
    price: "priceNewChildren",
    label: "Trẻ em"
  },
  {
    field: "quantityBaby",
    stock: "stockBaby",
    price: "priceNewBaby",
    label: "Em bé"
  }
] as const;

const invalidItem = (item: CartDetail) =>
  quantities.some(
    ({ field, stock }) =>
      !Number.isSafeInteger(item[field]) ||
      item[field] < 0 ||
      item[field] > Math.min(1000, item[stock])
  ) || item.quantityAdult + item.quantityChildren + item.quantityBaby < 1;

export default function CartPage() {
  const [items, setItems] = useState<CartDetail[]>([]);
  const [settings, setSettings] = useState<PageData>({});
  const [rewardPolicy, setRewardPolicy] = useState<RewardPolicy | null>(null);
  const [customerVouchers, setCustomerVouchers] = useState<CustomerVoucher[]>(
    []
  );
  const [customerSignedIn, setCustomerSignedIn] = useState(false);
  const [campaignCoupons, setCampaignCoupons] = useState<CampaignCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const quoteRequest = useRef<AbortController | null>(null);
  const submitLock = useRef(false);
  const router = useRouter();
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api("/cart/detail", {
        method: "POST",
        body: JSON.stringify(readCart()),
        signal: controller.signal
      }),
      api("/cart", { signal: controller.signal }),
      api<RewardPolicy>("/customer/reward-policy", {
        signal: controller.signal
      }),
      api<CustomerAccount>("/customer/me", { signal: controller.signal }).catch(
        () => null
      )
    ])
      .then(([cart, page, policy, account]) => {
        const valid = cart.cart || [];
        setItems(valid);
        setSettings(page.data || {});
        if (policy.data) {
          setRewardPolicy(policy.data);
        }
        setCustomerVouchers(account?.data?.vouchers || []);
        setCampaignCoupons(account?.data?.campaignCoupons || []);
        setCustomerSignedIn(Boolean(account?.data));
        const requestedCoupon = new URLSearchParams(window.location.search).get(
          "coupon"
        );
        if (requestedCoupon)
          setCouponCode(requestedCoupon.trim().toUpperCase());
        saveCart(valid);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setError(error.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => {
      controller.abort();
      quoteRequest.current?.abort();
    };
  }, []);

  const selected = items.filter((item) => item.checked !== false);
  const subTotal = selected.reduce((sum, item) => sum + lineTotal(item), 0);
  const fingerprint = JSON.stringify({
    items: selected.map(cartPayload),
    prices: selected.map(lineTotal),
    couponCode
  });
  const activeQuote = quote?.fingerprint === fingerprint ? quote : null;
  const invalidSelection = selected.some(invalidItem) || selected.length > 20;

  const invalidateQuote = () => {
    quoteRequest.current?.abort();
    quoteRequest.current = null;
    setQuote(null);
    setQuoteBusy(false);
  };
  const updateCart = (next: CartDetail[], message = "") => {
    invalidateQuote();
    setItems(next);
    setError("");
    setNotice(
      saveCart(next)
        ? message
        : "Chưa lưu được thay đổi giỏ hàng trên trình duyệt."
    );
  };
  const checkCart = async (snapshot: CartDetail[], signal?: AbortSignal) => {
    const response = await api("/cart/detail", {
      method: "POST",
      body: JSON.stringify(snapshot.map(cartPayload)),
      signal
    });
    const valid = response.cart || [];
    const lookup = new Map(valid.map((item) => [cartKey(item), item]));
    const changed = snapshot
      .filter((item) => item.checked !== false)
      .some((item) => {
        const current = lookup.get(cartKey(item));
        return (
          !current ||
          quantities.some(({ field }) => current[field] !== item[field]) ||
          current.priceNewAdult !== item.priceNewAdult ||
          current.priceNewChildren !== item.priceNewChildren ||
          current.priceNewBaby !== item.priceNewBaby
        );
      });
    return { valid, changed };
  };
  const previewCoupon = async () => {
    invalidateQuote();
    if (!couponCode || !selected.length || invalidSelection) {
      setError(
        "Chọn tour, số lượng hợp lệ và nhập mã giảm giá trước khi áp dụng."
      );
      return;
    }
    const controller = new AbortController();
    quoteRequest.current = controller;
    setQuoteBusy(true);
    setError("");
    try {
      const checked = await checkCart(items, controller.signal);
      if (quoteRequest.current !== controller) {
        return;
      }
      if (checked.changed) {
        updateCart(
          checked.valid,
          "Giá hoặc số chỗ vừa thay đổi. Vui lòng kiểm tra giỏ hàng rồi áp dụng mã lại."
        );
        return;
      }
      const result = await api("/cart/coupon", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({ couponCode, items: selected.map(cartPayload) })
      });
      if (quoteRequest.current === controller) {
        setQuote({
          fingerprint,
          discount: result.discount || 0,
          subTotal: result.subTotal ?? subTotal,
          total: result.total ?? subTotal - (result.discount || 0)
        });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(
          error instanceof Error
            ? error.message
            : "Chưa kiểm tra được mã giảm giá."
        );
      }
    } finally {
      if (quoteRequest.current === controller) {
        quoteRequest.current = null;
        setQuoteBusy(false);
      }
    }
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      submitLock.current ||
      !selected.length ||
      invalidSelection ||
      (couponCode && !activeQuote)
    ) {
      return;
    }
    submitLock.current = true;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const checked = await checkCart(items);
      if (checked.changed) {
        updateCart(
          checked.valid,
          "Giá hoặc số chỗ vừa thay đổi. Vui lòng kiểm tra lại trước khi đặt."
        );
        return;
      }
      if (activeQuote) {
        const latest = await api("/cart/coupon", {
          method: "POST",
          body: JSON.stringify({
            couponCode,
            items: selected.map(cartPayload)
          })
        });
        if (
          latest.discount !== activeQuote.discount ||
          latest.subTotal !== activeQuote.subTotal ||
          latest.total !== activeQuote.total
        ) {
          invalidateQuote();
          setNotice(
            "Giá trị mã giảm giá vừa thay đổi. Vui lòng áp dụng lại mã."
          );
          return;
        }
      }
      const result = await api("/order/create", {
        method: "POST",
        body: JSON.stringify({
          fullName: form.get("fullName"),
          phone: form.get("phone"),
          email: form.get("email") || "",
          reminderOptIn: form.get("reminderOptIn") === "on",
          note: form.get("note"),
          paymentMethod: form.get("paymentMethod"),
          paymentPlan: form.get("paymentPlan") || "full",
          couponCode,
          items: selected.map(cartPayload)
        })
      });
      const ordered = new Set(selected.map(cartKey));
      saveCart(checked.valid.filter((item) => !ordered.has(cartKey(item))));
      router.push(
        `/order/success?${new URLSearchParams({ orderCode: result.orderCode || "", phone: result.phone || "" })}`
      );
    } catch (error) {
      invalidateQuote();
      if (error instanceof ApiError && error.status === 401) {
        router.push("/account?mode=signin&returnTo=%2Fcart");
        return;
      }
      setError(error instanceof Error ? error.message : "Chưa đặt được tour.");
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <main className="container">
        <p role="status">Đang kiểm tra giá và số chỗ…</p>
      </main>
    );
  }
  return (
    <main>
      <section className="section-11">
        <div className="container">
          <div className="inner-wrap">
            <div className="inner-head">
              <h1 className="inner-title">Giỏ Hàng</h1>
              <Link
                className="inner-back"
                href="/"
              >
                Quay lại mua hàng
                <i className="fa-solid fa-angle-right" />
              </Link>
            </div>
            {error && (
              <p
                role="alert"
                className="error"
              >
                {error}
              </p>
            )}
            {notice && (
              <p
                role="status"
                className="success"
              >
                {notice}
              </p>
            )}
            {!items.length ? (
              <div className="inner-no-data">
                Giỏ hàng chưa có tour hợp lệ để đặt.{" "}
                <Link href="/search">Khám phá tour →</Link>
              </div>
            ) : (
              <>
                <label className="row cart-select-all">
                  <input
                    type="checkbox"
                    checked={selected.length === items.length}
                    disabled={busy}
                    onChange={(event) =>
                      updateCart(
                        items.map((item) => ({
                          ...item,
                          checked: event.target.checked
                        }))
                      )
                    }
                  />
                  Chọn tất cả ({selected.length}/{items.length})
                </label>
                <div className="inner-tour-list">
                  {items.map((item, index) => (
                    <article
                      className="inner-tour-item"
                      key={cartKey(item)}
                    >
                      <div className="inner-actions">
                        <button
                          type="button"
                          className="inner-delete"
                          disabled={busy}
                          aria-label={`Bỏ ${item.name} khỏi giỏ`}
                          onClick={() =>
                            updateCart(items.filter((_, i) => i !== index))
                          }
                        >
                          <i className="fa-solid fa-xmark" />
                        </button>
                        <input
                          className="inner-check"
                          type="checkbox"
                          checked={item.checked !== false}
                          disabled={busy}
                          aria-label={`Chọn ${item.name}`}
                          onChange={(event) =>
                            updateCart(
                              items.map((record, i) =>
                                i === index
                                  ? { ...record, checked: event.target.checked }
                                  : record
                              )
                            )
                          }
                        />
                      </div>
                      <div className="inner-product">
                        <div className="inner-image">
                          <Link href={`/tour/${item.slug}`}>
                            <img
                              src={
                                item.avatar ||
                                "/assets/images/tour-placeholder.svg"
                              }
                              alt={item.name}
                            />
                          </Link>
                        </div>
                        <div className="inner-content">
                          <div className="inner-title">
                            <Link href={`/tour/${item.slug}`}>{item.name}</Link>
                          </div>
                          <div className="inner-meta">
                            <div>
                              Ngày Khởi Hành:
                              <b>{item.departureDate || "Đang cập nhật"}</b>
                            </div>
                            <div>
                              Khởi Hành Tại:<b>{item.cityName}</b>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="inner-quantity">
                        <div className="inner-label">Số Lượng Hành Khách</div>
                        <div className="inner-list">
                          {quantities.map(({ field, stock, price, label }) => (
                            <div
                              className="inner-item"
                              key={field}
                            >
                              <div className="inner-item-label">{label}:</div>
                              <div className="inner-item-input">
                                <input
                                  type="number"
                                  min="0"
                                  max={Math.min(1000, item[stock])}
                                  step="1"
                                  value={item[field]}
                                  disabled={busy}
                                  aria-label={`${label} - ${item.name}`}
                                  onChange={(event) => {
                                    const value =
                                      event.target.value === ""
                                        ? 0
                                        : event.target.valueAsNumber;
                                    updateCart(
                                      items.map((record, i) =>
                                        i === index
                                          ? { ...record, [field]: value }
                                          : record
                                      )
                                    );
                                  }}
                                />
                              </div>
                              <div className="inner-item-price">
                                <span>{item[field]}</span>
                                <span>x</span>
                                <span className="inner-hl">
                                  {Number(item[price] || 0).toLocaleString(
                                    "vi-VN"
                                  )}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                      {item.checked !== false && invalidItem(item) && (
                        <p className="error">
                          Chọn ít nhất một hành khách; số lượng phải là số
                          nguyên không âm và không vượt số chỗ.
                        </p>
                      )}
                    </article>
                  ))}
                </div>
                <div className="inner-coupon">
                  {rewardPolicy && (
                    <div className="cart-reward-policy">
                      <div className="cart-reward-policy-copy">
                        <strong>
                          {rewardPolicy.active
                            ? "Ưu đãi điểm thưởng"
                            : "Điểm thưởng đang tạm dừng"}
                        </strong>
                        <p>
                          {rewardPolicy.active
                            ? `Đổi ${rewardPolicy.redemptionPoints} điểm lấy voucher ${rewardPolicy.voucherPercent}%, tối đa ${money(rewardPolicy.voucherMaxDiscount)}.`
                            : "Voucher đã nhận vẫn dùng được đến ngày hết hạn."}
                        </p>
                      </div>
                      {customerVouchers.length > 0 ? (
                        <div className="cart-reward-vouchers">
                          <span>Chọn voucher của bạn</span>
                          <div>
                            {customerVouchers
                              .filter(
                                (voucher) =>
                                  !voucher.usedOrderId &&
                                  !voucher.reservedOrderId &&
                                  new Date(voucher.expiresAt).getTime() >
                                    Date.now()
                              )
                              .map((voucher) => (
                                <button
                                  key={voucher.id}
                                  type="button"
                                  className={
                                    couponCode === voucher.code
                                      ? "selected"
                                      : ""
                                  }
                                  onClick={() => {
                                    invalidateQuote();
                                    setCouponCode(voucher.code);
                                    setError("");
                                    setNotice(
                                      "Đã chọn voucher. Bấm Dùng mã để tính ưu đãi."
                                    );
                                  }}
                                >
                                  {voucher.code} · giảm {voucher.percent}%
                                </button>
                              ))}
                          </div>
                        </div>
                      ) : customerSignedIn ? (
                        <Link
                          className="cart-reward-signin"
                          href="/account/rewards"
                        >
                          Chưa có voucher khả dụng. Xem điểm thưởng
                        </Link>
                      ) : (
                        <Link
                          className="cart-reward-signin"
                          href="/account?mode=signin&returnTo=%2Fcart"
                        >
                          Đăng nhập để xem voucher của bạn
                        </Link>
                      )}
                    </div>
                  )}
                  {customerSignedIn && campaignCoupons.length > 0 && (
                    <div className="cart-reward-vouchers">
                      <span>Voucher chiến dịch đã lưu</span>
                      <div>
                        {campaignCoupons.map((voucher) => (
                          <button
                            key={voucher.id}
                            type="button"
                            disabled={!voucher.canUse}
                            className={
                              couponCode === voucher.code ? "selected" : ""
                            }
                            title={
                              voucher.canUse
                                ? "Áp dụng voucher"
                                : "Voucher chưa lưu, hết hạn hoặc hết lượt"
                            }
                            onClick={() => {
                              invalidateQuote();
                              setCouponCode(voucher.code);
                              setError("");
                              setNotice(
                                "Đã chọn voucher chiến dịch. Bấm Dùng mã để tính ưu đãi."
                              );
                            }}
                          >
                            {voucher.code} · giảm {voucher.percent}%
                            {voucher.canUse ? "" : " · không khả dụng"}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void previewCoupon();
                    }}
                  >
                    <input
                      name="couponCode"
                      aria-label="Mã giảm giá"
                      placeholder="Nhập mã giảm giá"
                      value={couponCode}
                      maxLength={40}
                      onChange={(event) => {
                        invalidateQuote();
                        setCouponCode(event.target.value.trim().toUpperCase());
                        setError("");
                      }}
                    />
                    <button
                      aria-label="Áp dụng mã"
                      disabled={quoteBusy || !couponCode}
                    >
                      {quoteBusy ? "Đang kiểm tra mã…" : "Dùng Mã"}
                    </button>
                  </form>
                </div>
                <div
                  className="inner-list-price"
                  aria-live="polite"
                >
                  <div className="inner-item">
                    <div className="inner-label">Tạm tính:</div>
                    <div className="inner-price">
                      {money(activeQuote?.subTotal ?? subTotal)}
                    </div>
                  </div>
                  <div className="inner-item">
                    <div className="inner-label">Giảm:</div>
                    <div
                      className="inner-price"
                      data-testid="cart-discount"
                    >
                      {money(activeQuote?.discount || 0)}
                    </div>
                  </div>
                  <div className="inner-item">
                    <div className="inner-label">Thanh toán:</div>
                    <div
                      className="inner-price-hl"
                      data-testid="cart-total"
                    >
                      {money(activeQuote?.total ?? subTotal)}
                    </div>
                  </div>
                </div>
                {couponCode && !activeQuote && (
                  <p className="field-hint">
                    Áp dụng mã để xem tổng tiền trước khi đặt. Khi thay đổi giỏ
                    hàng, cần áp dụng lại mã.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </section>
      {!!items.length && (
        <section className="section-12">
          <div className="container">
            <div className="inner-wrap">
              <form onSubmit={submit}>
                <fieldset
                  disabled={busy}
                  className="plain-fieldset restored-checkout"
                >
                  <div className="inner-info">
                    <div className="inner-title-main">Thông Tin Khách Hàng</div>
                    <div className="inner-list-group">
                      <div className="inner-group">
                        <input
                          name="fullName"
                          aria-label="Họ và tên"
                          placeholder="Họ và tên"
                          minLength={2}
                          maxLength={80}
                          autoComplete="name"
                          required
                        />
                      </div>
                      <div className="inner-group">
                        <input
                          name="phone"
                          aria-label="Số điện thoại"
                          placeholder="Số điện thoại"
                          type="tel"
                          pattern="0[0-9]{9}"
                          autoComplete="tel"
                          required
                        />
                        <label>
                          Email nhận xác nhận
                          <input
                            name="email"
                            type="email"
                            placeholder="Email (không bắt buộc)"
                          />
                        </label>
                        <label>
                          <input
                            name="reminderOptIn"
                            type="checkbox"
                          />{" "}
                          Nhận email nhắc lịch khởi hành
                        </label>
                      </div>
                      <div className="inner-group inner-two-col">
                        <textarea
                          name="note"
                          aria-label="Ghi chú"
                          placeholder="Ghi chú"
                          maxLength={2000}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="inner-method">
                    <div className="inner-title-main">
                      Chọn phương thức thanh toán
                    </div>
                    <div className="inner-list">
                      {[
                        {
                          value: "money",
                          label: "Thanh toán tiền mặt khi đi tour",
                          available: true
                        },
                        {
                          value: "zalopay",
                          label: "ZaloPay",
                          available: settings.paymentAvailable?.zalopay
                        },
                        {
                          value: "vnpay",
                          label: "VNPay",
                          available: settings.paymentAvailable?.vnpay
                        },
                        {
                          value: "bank",
                          label: "Chuyển khoản ngân hàng",
                          available:
                            settings.settingWebsiteInfo?.bankName &&
                            settings.settingWebsiteInfo?.bankAccountNumber
                        }
                      ]
                        .filter((method) => method.available)
                        .map((method) => (
                          <div
                            className="inner-item"
                            key={method.value}
                          >
                            <input
                              type="radio"
                              id={`method-${method.value}`}
                              name="paymentMethod"
                              value={method.value}
                              defaultChecked={method.value === "money"}
                            />
                            <label htmlFor={`method-${method.value}`}>
                              {method.label}
                            </label>
                          </div>
                        ))}
                    </div>
                  </div>
                  <label>
                    Kế hoạch thanh toán
                    <select
                      name="paymentPlan"
                      defaultValue="full"
                    >
                      <option value="full">Thanh toán toàn bộ</option>
                      <option value="deposit">
                        Đặt cọc 30%, trả phần còn lại trước 3 ngày
                      </option>
                    </select>
                  </label>
                  <p>
                    Đặt cọc áp dụng khi tất cả tour khởi hành sau ít nhất 7
                    ngày.
                  </p>
                  {!selected.length && <p>Vui lòng chọn ít nhất một tour.</p>}
                  {selected.length > 20 && (
                    <p className="error">
                      Mỗi đơn đặt tối đa 20 tour. Vui lòng bỏ chọn bớt tour.
                    </p>
                  )}
                  <div className="inner-button">
                    <button
                      aria-label="Xác nhận đặt tour"
                      disabled={
                        busy ||
                        quoteBusy ||
                        !selected.length ||
                        invalidSelection ||
                        Boolean(couponCode && !activeQuote)
                      }
                    >
                      {busy ? "Đang xác nhận…" : "ĐẶT TOUR"}
                    </button>
                  </div>
                </fieldset>
              </form>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
