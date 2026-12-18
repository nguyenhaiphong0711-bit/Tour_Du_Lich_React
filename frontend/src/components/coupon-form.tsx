"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

export default function CouponForm({ refresh }: { refresh: (message?: string) => void }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const result = await api("/admin/coupon/save", { method: "POST", body: JSON.stringify({
        code: form.get("code"), percent: Number(form.get("percent")), minTotal: Number(form.get("minTotal")), maxDiscount: Number(form.get("maxDiscount")), expiresAt: form.get("expiresAt"), status: form.get("status")
      }) });
      setMessage(result.message || "Đã lưu.");
      refresh(result.message || "Đã lưu mã giảm giá.");
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Không thể lưu mã.");
    } finally {
      setBusy(false);
    }
  };
  return <section className="section-8"><form onSubmit={submit}>
    <label className="inner-group">Mã<input name="code" pattern="[A-Za-z0-9_-]{3,40}" required /></label>
    <label className="inner-group">Giảm (%)<input name="percent" type="number" min="1" max="100" required /></label>
    <label className="inner-group">Đơn tối thiểu<input name="minTotal" type="number" min="0" defaultValue="0" required /></label>
    <label className="inner-group">Giảm tối đa (0: không giới hạn)<input name="maxDiscount" type="number" min="0" defaultValue="0" required /></label>
    <label className="inner-group">Hết hạn<input name="expiresAt" type="datetime-local" required /></label>
    <label className="inner-group">Trạng thái<select name="status"><option value="active">Hoạt động</option><option value="inactive">Tạm dừng</option></select></label>
    <div className="inner-button inner-two-col"><button disabled={busy}>Lưu mã giảm giá</button></div>{message && <p role="status">{message}</p>}
  </form></section>;
}
