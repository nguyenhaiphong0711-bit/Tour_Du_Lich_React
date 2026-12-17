"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { readCart } from "@/components/booking-form";
import { money } from "@/components/tours";
import type { CartDetail, PageData } from "@/types/api";
import { useRouter } from "next/navigation";

export default function CartPage() {
  const [items, setItems] = useState<CartDetail[]>([]);
  const [settings, setSettings] = useState<PageData>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  useEffect(() => {
    Promise.all([api("/cart/detail", { method: "POST", body: JSON.stringify(readCart()) }), api("/cart")])
      .then(([cart, page]) => {
        const valid = cart.cart || [];
        setItems(valid);
        setSettings(page.data || {});
        localStorage.setItem("tour-cart", JSON.stringify(valid.map(item => ({ tourId: item.tourId, locationFrom: item.locationFrom, quantityAdult: item.quantityAdult, quantityChildren: item.quantityChildren, quantityBaby: item.quantityBaby, checked: true }))));
      }).catch(error => setError(error.message)).finally(() => setLoading(false));
  }, []);
  const remove = (index: number) => {
    const next = items.filter((_, itemIndex) => itemIndex !== index);
    setItems(next);
    localStorage.setItem("tour-cart", JSON.stringify(next));
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await api("/order/create", { method: "POST", body: JSON.stringify({
        fullName: form.get("fullName"), phone: form.get("phone"), note: form.get("note"), paymentMethod: form.get("paymentMethod"), couponCode: form.get("couponCode"),
        items: items.map(item => ({ tourId: item.tourId, locationFrom: item.locationFrom, quantityAdult: item.quantityAdult, quantityChildren: item.quantityChildren, quantityBaby: item.quantityBaby }))
      }) });
      localStorage.removeItem("tour-cart");
      router.push(`/order/success?${new URLSearchParams({ orderCode: result.orderCode || "", phone: result.phone || "" })}`);
    } catch(error) {
      setError(error instanceof Error ? error.message : "Chưa đặt được tour.");
    } finally {
      setBusy(false);
    }
  };
  if(loading) {
    return <p role="status">Đang kiểm tra giá và số chỗ…</p>;
  }
  const total = items.reduce((sum, item) => sum + item.quantityAdult * item.priceNewAdult + item.quantityChildren * item.priceNewChildren + item.quantityBaby * item.priceNewBaby, 0);
  return <><h1>Giỏ hàng của bạn</h1>{error && <p role="alert" className="error">{error}</p>}
    {!items.length ? <div className="panel"><p>Giỏ hàng chưa có tour hợp lệ để đặt.</p><Link href="/search">Khám phá tour →</Link></div> : <div className="detail"><section>
      {items.map((item, index) => <article className="panel" key={`${item.tourId}-${item.locationFrom}`}><h2>{item.name}</h2><p>{item.cityName}</p>
        <p>{item.quantityAdult} người lớn · {item.quantityChildren} trẻ em · {item.quantityBaby} em bé</p>
        <button type="button" className="secondary" onClick={() => remove(index)}>Bỏ khỏi giỏ</button></article>)}
      <div className="panel"><p>Tạm tính trước mã giảm giá</p><strong className="price">{money(total)}</strong></div>
    </section><form className="panel stack" onSubmit={submit}><h2>Thông tin đặt tour</h2>
      <label>Họ và tên<input name="fullName" minLength={2} maxLength={80} autoComplete="name" required /></label>
      <label>Số điện thoại<input name="phone" type="tel" pattern="0[0-9]{9}" autoComplete="tel" required /></label>
      <label>Mã giảm giá<input name="couponCode" maxLength={40} /></label><label>Ghi chú<textarea name="note" maxLength={2000} /></label>
      <label>Thanh toán<select name="paymentMethod"><option value="money">Tiền mặt</option>{settings.settingWebsiteInfo?.bankName && settings.settingWebsiteInfo?.bankAccountNumber && <option value="bank">Chuyển khoản</option>}{settings.paymentAvailable?.vnpay && <option value="vnpay">VNPay</option>}{settings.paymentAvailable?.zalopay && <option value="zalopay">ZaloPay</option>}</select></label>
      <button disabled={busy}>{busy ? "Đang xác nhận…" : "Xác nhận đặt tour"}</button>
    </form></div>}
  </>;
}
