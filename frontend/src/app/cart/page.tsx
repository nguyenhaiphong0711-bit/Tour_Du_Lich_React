"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { cartKey, cartPayload, lineTotal, readCart, saveCart } from "@/lib/cart";
import { money } from "@/components/tours";
import type { CartDetail, PageData } from "@/types/api";

interface Quote {
  fingerprint: string;
  discount: number;
  subTotal: number;
  total: number;
}
const quantities = [
  { field: "quantityAdult", stock: "stockAdult", price: "priceNewAdult", label: "Người lớn" },
  { field: "quantityChildren", stock: "stockChildren", price: "priceNewChildren", label: "Trẻ em" },
  { field: "quantityBaby", stock: "stockBaby", price: "priceNewBaby", label: "Em bé" }
] as const;

const invalidItem = (item: CartDetail) => quantities.some(({ field, stock }) =>
  !Number.isSafeInteger(item[field]) || item[field] < 0 || item[field] > Math.min(1000, item[stock])) ||
  item.quantityAdult + item.quantityChildren + item.quantityBaby < 1;

export default function CartPage() {
  const [items, setItems] = useState<CartDetail[]>([]);
  const [settings, setSettings] = useState<PageData>({});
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
      api("/cart/detail", { method: "POST", body: JSON.stringify(readCart()), signal: controller.signal }),
      api("/cart", { signal: controller.signal })
    ]).then(([cart, page]) => {
      const valid = cart.cart || [];
      setItems(valid);
      setSettings(page.data || {});
      saveCart(valid);
    }).catch(error => {
      if(!controller.signal.aborted) {
        setError(error.message);
      }
    }).finally(() => {
      if(!controller.signal.aborted) {
        setLoading(false);
      }
    });
    return () => {
      controller.abort();
      quoteRequest.current?.abort();
    };
  }, []);

  const selected = items.filter(item => item.checked !== false);
  const subTotal = selected.reduce((sum, item) => sum + lineTotal(item), 0);
  const fingerprint = JSON.stringify({ items: selected.map(cartPayload), prices: selected.map(lineTotal), couponCode });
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
    setNotice(saveCart(next) ? message : "Chưa lưu được thay đổi giỏ hàng trên trình duyệt.");
  };
  const checkCart = async (snapshot: CartDetail[], signal?: AbortSignal) => {
    const response = await api("/cart/detail", { method: "POST", body: JSON.stringify(snapshot.map(cartPayload)), signal });
    const valid = response.cart || [];
    const lookup = new Map(valid.map(item => [cartKey(item), item]));
    const changed = snapshot.filter(item => item.checked !== false).some(item => {
      const current = lookup.get(cartKey(item));
      return !current || quantities.some(({ field }) => current[field] !== item[field]) ||
        current.priceNewAdult !== item.priceNewAdult || current.priceNewChildren !== item.priceNewChildren || current.priceNewBaby !== item.priceNewBaby;
    });
    return { valid, changed };
  };
  const previewCoupon = async () => {
    invalidateQuote();
    if(!couponCode || !selected.length || invalidSelection) {
      setError("Chọn tour, số lượng hợp lệ và nhập mã giảm giá trước khi áp dụng.");
      return;
    }
    const controller = new AbortController();
    quoteRequest.current = controller;
    setQuoteBusy(true);
    setError("");
    try {
      const checked = await checkCart(items, controller.signal);
      if(quoteRequest.current !== controller) {
        return;
      }
      if(checked.changed) {
        updateCart(checked.valid, "Giá hoặc số chỗ vừa thay đổi. Vui lòng kiểm tra giỏ hàng rồi áp dụng mã lại.");
        return;
      }
      const result = await api("/cart/coupon", {
        method: "POST", signal: controller.signal,
        body: JSON.stringify({ couponCode, items: selected.map(cartPayload) })
      });
      if(quoteRequest.current === controller) {
        setQuote({ fingerprint, discount: result.discount || 0, subTotal: result.subTotal ?? subTotal, total: result.total ?? subTotal - (result.discount || 0) });
      }
    } catch(error) {
      if(!controller.signal.aborted) {
        setError(error instanceof Error ? error.message : "Chưa kiểm tra được mã giảm giá.");
      }
    } finally {
      if(quoteRequest.current === controller) {
        quoteRequest.current = null;
        setQuoteBusy(false);
      }
    }
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if(submitLock.current || !selected.length || invalidSelection || (couponCode && !activeQuote)) {
      return;
    }
    submitLock.current = true;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const checked = await checkCart(items);
      if(checked.changed) {
        updateCart(checked.valid, "Giá hoặc số chỗ vừa thay đổi. Vui lòng kiểm tra lại trước khi đặt.");
        return;
      }
      if(activeQuote) {
        const latest = await api("/cart/coupon", { method: "POST", body: JSON.stringify({ couponCode, items: selected.map(cartPayload) }) });
        if(latest.discount !== activeQuote.discount || latest.subTotal !== activeQuote.subTotal || latest.total !== activeQuote.total) {
          invalidateQuote();
          setNotice("Giá trị mã giảm giá vừa thay đổi. Vui lòng áp dụng lại mã.");
          return;
        }
      }
      const result = await api("/order/create", { method: "POST", body: JSON.stringify({
        fullName: form.get("fullName"), phone: form.get("phone"), note: form.get("note"),
        paymentMethod: form.get("paymentMethod"), couponCode,
        items: selected.map(cartPayload)
      }) });
      const ordered = new Set(selected.map(cartKey));
      saveCart(checked.valid.filter(item => !ordered.has(cartKey(item))));
      router.push(`/order/success?${new URLSearchParams({ orderCode: result.orderCode || "", phone: result.phone || "" })}`);
    } catch(error) {
      invalidateQuote();
      setError(error instanceof Error ? error.message : "Chưa đặt được tour.");
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  if(loading) {
    return <p role="status">Đang kiểm tra giá và số chỗ…</p>;
  }
  return <><h1>Giỏ hàng của bạn</h1>
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status" className="success">{notice}</p>}
    {!items.length ? <div className="panel"><p>Giỏ hàng chưa có tour hợp lệ để đặt.</p><Link href="/search">Khám phá tour →</Link></div> :
      <div className="detail"><section>
        <label className="row panel"><input type="checkbox" checked={selected.length === items.length} disabled={busy}
          onChange={event => updateCart(items.map(item => ({ ...item, checked: event.target.checked })))} />Chọn tất cả ({selected.length}/{items.length})</label>
        {items.map((item, index) => <article className="panel" key={cartKey(item)}>
          <label className="row"><input type="checkbox" checked={item.checked !== false} disabled={busy} aria-label={`Chọn ${item.name}`}
            onChange={event => updateCart(items.map((record, i) => i === index ? { ...record, checked: event.target.checked } : record))} />
            <strong>{item.name}</strong></label>
          <p>{item.cityName} · {item.departureDate || "Đang cập nhật ngày đi"}</p>
          <div className="form-grid">{quantities.map(({ field, stock, price, label }) => <label key={field}>{label}
            <input type="number" min="0" max={Math.min(1000, item[stock])} step="1" value={item[field]} disabled={busy}
              aria-label={`${label} - ${item.name}`} onChange={event => {
                const value = event.target.value === "" ? 0 : event.target.valueAsNumber;
                updateCart(items.map((record, i) => i === index ? { ...record, [field]: value } : record));
              }} /><span className="muted">Còn {item[stock]} chỗ · {money(item[price])}/khách</span>
          </label>)}</div>
          {item.checked !== false && invalidItem(item) && <p className="error">Chọn ít nhất một hành khách; số lượng phải là số nguyên không âm và không vượt số chỗ.</p>}
          <p className="price">{money(lineTotal(item))}</p>
          <button type="button" className="secondary" disabled={busy} onClick={() => updateCart(items.filter((_, i) => i !== index))}>Bỏ khỏi giỏ</button>
        </article>)}
      </section><form className="panel stack" onSubmit={submit}>
        <fieldset disabled={busy} className="plain-fieldset stack"><h2>Thông tin đặt tour</h2>
          <label>Họ và tên<input name="fullName" minLength={2} maxLength={80} autoComplete="name" required /></label>
          <label>Số điện thoại<input name="phone" type="tel" pattern="0[0-9]{9}" autoComplete="tel" required /></label>
          <label>Mã giảm giá<input name="couponCode" value={couponCode} maxLength={40} onChange={event => {
            invalidateQuote();
            setCouponCode(event.target.value.trim().toUpperCase());
            setError("");
          }} /></label>
          <button type="button" className="secondary" disabled={quoteBusy || !couponCode} onClick={() => void previewCoupon()}>{quoteBusy ? "Đang kiểm tra mã…" : "Áp dụng mã"}</button>
          <div aria-live="polite" className="cart-summary">
            <p>Đã chọn {selected.length} tour</p><p>Tạm tính: <strong>{money(activeQuote?.subTotal ?? subTotal)}</strong></p>
            <p>Giảm giá: <strong data-testid="cart-discount">{money(activeQuote?.discount || 0)}</strong></p>
            <p>Tổng dự kiến: <strong className="price" data-testid="cart-total">{money(activeQuote?.total ?? subTotal)}</strong></p>
          </div>
          {couponCode && !activeQuote && <p className="muted">Áp dụng mã để xem tổng tiền trước khi đặt. Khi thay đổi giỏ hàng, cần áp dụng lại mã.</p>}
          {!selected.length && <p>Vui lòng chọn ít nhất một tour.</p>}
          {selected.length > 20 && <p className="error">Mỗi đơn đặt tối đa 20 tour. Vui lòng bỏ chọn bớt tour.</p>}
          <label>Ghi chú<textarea name="note" maxLength={2000} /></label>
          <label>Thanh toán<select name="paymentMethod"><option value="money">Tiền mặt</option>
            {settings.settingWebsiteInfo?.bankName && settings.settingWebsiteInfo?.bankAccountNumber && <option value="bank">Chuyển khoản</option>}
            {settings.paymentAvailable?.vnpay && <option value="vnpay">VNPay</option>}
            {settings.paymentAvailable?.zalopay && <option value="zalopay">ZaloPay</option>}
          </select></label>
          <button disabled={busy || quoteBusy || !selected.length || invalidSelection || Boolean(couponCode && !activeQuote)}>{busy ? "Đang xác nhận…" : "Xác nhận đặt tour"}</button>
        </fieldset>
      </form></div>}
  </>;
}
