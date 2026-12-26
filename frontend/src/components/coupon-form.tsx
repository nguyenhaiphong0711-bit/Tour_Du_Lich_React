"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type CouponSummary = {
  id?: string;
  _id?: string;
  code: string;
  percent: number;
  usageLimit?: number;
  perCustomerLimit?: number;
  claimable?: boolean;
  claimLimit?: number;
  claimedCount?: number;
  usedCount?: number;
  reservedCount?: number;
  expiresAt: string;
  status: string;
};

export default function CouponForm({
  refresh,
  coupons = []
}: {
  refresh: (message?: string) => void;
  coupons?: CouponSummary[];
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
          usageLimit: Number(form.get("usageLimit")),
          perCustomerLimit: Number(form.get("perCustomerLimit")),
          claimable: form.get("claimable") === "on",
          claimLimit: Number(form.get("claimLimit")),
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
            htmlFor="coupon-usage-limit"
          >
            Số lượt sử dụng tối đa (0 = không giới hạn)
          </label>
          <input
            id="coupon-usage-limit"
            name="usageLimit"
            type="number"
            min="0"
            max="10000000"
            defaultValue="0"
            required
          />
        </div>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="coupon-per-customer-limit"
          >
            Số lượt mỗi tài khoản (0 = không giới hạn)
          </label>
          <input
            id="coupon-per-customer-limit"
            name="perCustomerLimit"
            type="number"
            min="0"
            max="10000"
            defaultValue="0"
            required
          />
        </div>
        <div className="inner-group">
          <label>
            <input
              name="claimable"
              type="checkbox"
            />
            Cho phép khách lưu voucher vào tài khoản
          </label>
        </div>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="coupon-claim-limit"
          >
            Số lượt nhận tối đa (0 = không giới hạn)
          </label>
          <input
            id="coupon-claim-limit"
            name="claimLimit"
            type="number"
            min="0"
            max="10000000"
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

      <section
        className="table-2"
        style={{ marginTop: "24px" }}
      >
        <h2 className="box-title">Mã đang phát hành</h2>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Mã</th>
                <th>Mức giảm</th>
                <th>Voucher đã lưu</th>
                <th>Lượt đã dùng</th>
                <th>Đang giữ</th>
                <th>Giới hạn tổng</th>
                <th>Tối đa/tài khoản</th>
                <th>Hết hạn</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((coupon) => (
                <tr key={coupon.id || coupon._id || coupon.code}>
                  <td>{coupon.code}</td>
                  <td>{coupon.percent}%</td>
                  <td>
                    {coupon.claimable
                      ? `${coupon.claimedCount || 0} / ${coupon.claimLimit || "∞"}`
                      : "Không phát hành"}
                  </td>
                  <td>{coupon.usedCount || 0}</td>
                  <td>{coupon.reservedCount || 0}</td>
                  <td>
                    {coupon.usageLimit ? coupon.usageLimit : "Không giới hạn"}
                  </td>
                  <td>
                    {coupon.perCustomerLimit
                      ? coupon.perCustomerLimit
                      : "Không giới hạn"}
                  </td>
                  <td>
                    {new Date(coupon.expiresAt).toLocaleDateString("vi-VN")}
                  </td>
                  <td>
                    {coupon.status === "active" ? "Đang hoạt động" : "Tạm dừng"}
                  </td>
                </tr>
              ))}
              {coupons.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="empty-cell"
                  >
                    Chưa có mã giảm giá.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
