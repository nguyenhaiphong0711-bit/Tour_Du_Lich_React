"use client";
import { Fragment, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type ClaimReportItem = {
  customerId: string;
  fullName: string;
  email: string;
  phone: string;
  claimedAt: string;
  usedCount: number;
  reservedCount: number;
  updatedAt: string;
};

type ClaimReport = {
  items: ClaimReportItem[];
  total: number;
  page: number;
  pageCount: number;
};

type CouponSummary = {
  id?: string;
  _id?: string;
  code: string;
  percent: number;
  minTotal?: number;
  maxDiscount?: number;
  usageLimit?: number;
  perCustomerLimit?: number;
  claimable?: boolean;
  claimOpen?: boolean;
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
  const [expandedCoupon, setExpandedCoupon] = useState("");
  const [claimReport, setClaimReport] = useState<ClaimReport | null>(null);
  const [claimsLoading, setClaimsLoading] = useState(false);
  const [editingCode, setEditingCode] = useState("");
  const formRef = useRef<HTMLFormElement | null>(null);
  const loadClaims = async (couponId: string, page = 1) => {
    setClaimsLoading(true);
    try {
      const result = await api<ClaimReport>(
        "/admin/coupon/" + couponId + "/claims?page=" + page
      );
      setClaimReport(result.data || null);
      setExpandedCoupon(couponId);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Không tải được báo cáo voucher."
      );
    } finally {
      setClaimsLoading(false);
    }
  };
  const toggleClaims = async (couponId: string) => {
    if (expandedCoupon === couponId) {
      setExpandedCoupon("");
      return;
    }
    await loadClaims(couponId);
  };
  const downloadClaims = async (couponId: string, code: string) => {
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
      const response = await fetch(
        `${base}/admin/coupon/${couponId}/claims?format=csv`,
        { credentials: "include", cache: "no-store" }
      );
      if (!response.ok) {
        throw new Error("Không tải được báo cáo voucher.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "voucher-" + code + "-khach-nhan.csv";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Không tải được báo cáo voucher."
      );
    }
  };
  const editCoupon = (coupon: CouponSummary) => {
    const editForm = formRef.current;
    if (!editForm) return;
    const setValue = (name: string, value: string) => {
      const field = editForm.elements.namedItem(name);
      if (
        field instanceof HTMLInputElement ||
        field instanceof HTMLSelectElement
      ) {
        field.value = value;
      }
    };
    setValue("code", coupon.code);
    setValue("percent", String(coupon.percent));
    setValue("minTotal", String(coupon.minTotal || 0));
    setValue("maxDiscount", String(coupon.maxDiscount || 0));
    setValue("usageLimit", String(coupon.usageLimit || 0));
    setValue("perCustomerLimit", String(coupon.perCustomerLimit || 0));
    setValue("claimLimit", String(coupon.claimLimit || 0));
    setValue("status", coupon.status);
    const expiresAt = new Date(coupon.expiresAt);
    const localExpiry = new Date(
      expiresAt.getTime() - expiresAt.getTimezoneOffset() * 60000
    )
      .toISOString()
      .slice(0, 16);
    setValue("expiresAt", localExpiry);
    const claimable = editForm.elements.namedItem("claimable");
    const claimOpen = editForm.elements.namedItem("claimOpen");
    if (claimable instanceof HTMLInputElement)
      claimable.checked = Boolean(coupon.claimable);
    if (claimOpen instanceof HTMLInputElement)
      claimOpen.checked = coupon.claimOpen !== false;
    setEditingCode(coupon.code);
    editForm.scrollIntoView({ behavior: "smooth", block: "start" });
  };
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
          claimOpen: form.get("claimOpen") === "on",
          claimLimit: Number(form.get("claimLimit")),
          expiresAt: form.get("expiresAt"),
          status: form.get("status")
        })
      });
      setMessage(result.message || "Đã lưu.");
      formRef.current?.reset();
      setEditingCode("");
      refresh(result.message || "Đã lưu mã giảm giá.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể lưu mã.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="section-8">
      <form
        ref={formRef}
        onSubmit={submit}
      >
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
            readOnly={Boolean(editingCode)}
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
          <label>
            <input
              name="claimOpen"
              type="checkbox"
              defaultChecked
            />
            Mở nhận mới (chỉ áp dụng voucher chiến dịch)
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
          <button disabled={busy}>
            {editingCode ? "Lưu thay đổi" : "Tạo mã giảm giá"}
          </button>
          {editingCode && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                formRef.current?.reset();
                setEditingCode("");
              }}
            >
              Hủy chỉnh sửa
            </button>
          )}
        </div>
        {message && <p role="status">{message}</p>}
      </form>

      <section
        className="table-2"
        style={{ marginTop: "24px" }}
      >
        <h2 className="box-title">Mã giảm giá và báo cáo phát hành</h2>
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
                <Fragment key={coupon.id || coupon._id || coupon.code}>
                  <tr>
                    <td>{coupon.code}</td>
                    <td>{coupon.percent}%</td>
                    <td>
                      {coupon.claimable
                        ? `${coupon.claimedCount || 0} / ${coupon.claimLimit || "∞"}`
                        : "Không phát hành"}
                      {coupon.claimable && coupon.claimOpen === false && (
                        <small style={{ display: "block" }}>
                          Đã đóng nhận mới
                        </small>
                      )}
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
                      {coupon.status === "active"
                        ? "Đang hoạt động"
                        : "Tạm dừng"}
                      <div
                        style={{
                          display: "flex",
                          gap: "8px",
                          marginTop: "8px",
                          flexWrap: "wrap"
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => editCoupon(coupon)}
                        >
                          Chỉnh sửa
                        </button>
                      </div>
                      {coupon.claimable && (coupon.id || coupon._id) && (
                        <div
                          style={{
                            display: "flex",
                            gap: "8px",
                            marginTop: "8px",
                            flexWrap: "wrap"
                          }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              void toggleClaims(coupon.id || coupon._id || "")
                            }
                          >
                            {expandedCoupon === (coupon.id || coupon._id)
                              ? "Đóng danh sách"
                              : "Xem khách đã nhận"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadClaims(
                                coupon.id || coupon._id || "",
                                coupon.code
                              )
                            }
                          >
                            Xuất CSV
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                  {expandedCoupon === (coupon.id || coupon._id) && (
                    <tr>
                      <td colSpan={9}>
                        {claimsLoading ? (
                          <p role="status">
                            Đang tải danh sách khách nhận voucher...
                          </p>
                        ) : (
                          <div>
                            <p>
                              {claimReport?.total || 0} khách đã nhận ·{" "}
                              {coupon.usedCount || 0} lượt đã dùng ·{" "}
                              {coupon.reservedCount || 0} lượt đang giữ
                            </p>
                            {!claimReport?.items.length ? (
                              <p>Chưa có khách nhận voucher.</p>
                            ) : (
                              <div style={{ overflowX: "auto" }}>
                                <table>
                                  <thead>
                                    <tr>
                                      <th>Khách hàng</th>
                                      <th>Email</th>
                                      <th>Điện thoại</th>
                                      <th>Đã nhận</th>
                                      <th>Đã dùng</th>
                                      <th>Đang giữ</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {claimReport.items.map((item) => (
                                      <tr key={item.customerId}>
                                        <td>{item.fullName}</td>
                                        <td>{item.email || "—"}</td>
                                        <td>{item.phone || "—"}</td>
                                        <td>
                                          {new Date(
                                            item.claimedAt
                                          ).toLocaleString("vi-VN")}
                                        </td>
                                        <td>{item.usedCount}</td>
                                        <td>{item.reservedCount}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                            {claimReport && claimReport.pageCount > 1 && (
                              <div
                                style={{
                                  display: "flex",
                                  gap: "8px",
                                  alignItems: "center",
                                  marginTop: "12px"
                                }}
                              >
                                <button
                                  type="button"
                                  disabled={claimReport.page <= 1}
                                  onClick={() =>
                                    void loadClaims(
                                      coupon.id || coupon._id || "",
                                      claimReport.page - 1
                                    )
                                  }
                                >
                                  Trang trước
                                </button>
                                <span>
                                  Trang {claimReport.page} /{" "}
                                  {claimReport.pageCount}
                                </span>
                                <button
                                  type="button"
                                  disabled={
                                    claimReport.page >= claimReport.pageCount
                                  }
                                  onClick={() =>
                                    void loadClaims(
                                      coupon.id || coupon._id || "",
                                      claimReport.page + 1
                                    )
                                  }
                                >
                                  Trang sau
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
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
