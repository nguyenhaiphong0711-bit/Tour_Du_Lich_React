"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

export default function CouponForm({
  refresh
}: {
  refresh: (message?: string) => void;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const result = await api("/admin/coupon/save", {
        method: "POST",
        body: JSON.stringify({
          code: form.get("code"),
          percent: Number(form.get("percent")),
          minTotal: Number(form.get("minTotal")),
          maxDiscount: Number(form.get("maxDiscount")),
          expiresAt: form.get("expiresAt"),
          status: form.get("status")
        })
      });
      setMessage(result.message || "Đã lưu.");
      refresh(result.message || "Đã lưu mã giảm giá.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể lưu mã.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="section-8">
      <form onSubmit={submit}>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="coupon-code"
          >
            Mã giảm giá
          </label>
          <input
            id="coupon-code"
            name="code"
            pattern="[A-Za-z0-9_-]{3,40}"
            placeholder="VD: HEMOI"
            required
          />
        </div>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="coupon-percent"
          >
            Phần trăm giảm
          </label>
          <input
            id="coupon-percent"
            name="percent"
            type="number"
            min="1"
            max="100"
            required
          />
        </div>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="coupon-min"
          >
            Giá trị đơn tối thiểu
          </label>
          <input
            id="coupon-min"
            name="minTotal"
            type="number"
            min="0"
            defaultValue="0"
            required
          />
        </div>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="coupon-max"
          >
            Giảm tối đa (0 = không giới hạn)
          </label>
          <input
            id="coupon-max"
            name="maxDiscount"
            type="number"
            min="0"
            defaultValue="0"
            required
          />
        </div>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="coupon-expiry"
          >
            Hết hạn
          </label>
          <input
            id="coupon-expiry"
            name="expiresAt"
            type="datetime-local"
            required
          />
        </div>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="coupon-status"
          >
            Trạng thái
          </label>
          <select
            id="coupon-status"
            name="status"
          >
            <option value="active">Hoạt động</option>
            <option value="inactive">Tạm dừng</option>
          </select>
        </div>
        <div className="inner-button inner-two-col">
          <button disabled={busy}>Lưu mã giảm giá</button>
        </div>
        {message && <p role="status">{message}</p>}
      </form>
    </section>
  );
}
