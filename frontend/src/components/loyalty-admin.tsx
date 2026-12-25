"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { money } from "./tours";

type Policy = {
  active: boolean;
  pointsPerVnd: number;
  redemptionPoints: number;
  voucherPercent: number;
  voucherMaxDiscount: number;
  voucherValidityDays: number;
};
type PolicyChange = {
  actor: string;
  changedAt: string;
  from: Policy;
  to: Policy;
};
type Voucher = {
  id: string;
  code: string;
  customerName: string;
  customerEmail: string;
  pointsCost: number;
  percent: number;
  maxDiscount: number;
  expiresAt: string;
  createdAt: string;
  status: "available" | "reserved" | "used" | "expired";
};
type Props = {
  initial: Record<string, unknown>;
  refresh: (message?: string) => void;
};
const defaults: Policy = {
  active: true,
  pointsPerVnd: 10000,
  redemptionPoints: 100,
  voucherPercent: 5,
  voucherMaxDiscount: 500000,
  voucherValidityDays: 30
};
const statusText: Record<Voucher["status"], string> = {
  available: "Còn hiệu lực",
  reserved: "Đang giữ cho đơn",
  used: "Đã sử dụng",
  expired: "Đã hết hạn"
};

export default function LoyaltyAdmin({ initial, refresh }: Props) {
  const [policy, setPolicy] = useState<Policy>({
    ...defaults,
    ...((initial.policy || {}) as Partial<Policy>)
  });
  const [vouchers] = useState<Voucher[]>((initial.vouchers || []) as Voucher[]);
  const [history, setHistory] = useState<PolicyChange[]>(
    (
      ((initial.policy || {}) as { history?: PolicyChange[] }).history || []
    )
      .slice()
      .reverse()
  );
  const [stats] = useState<Record<string, number>>(
    (initial.stats || {}) as Record<string, number>
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const update = <K extends keyof Policy>(key: K, value: Policy[K]) => {
    setPolicy((current) => ({ ...current, [key]: value }));
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await api<{
        policy: Policy & { history: PolicyChange[] };
      }>("/admin/business/loyalty", {
        method: "PATCH",
        body: JSON.stringify(policy)
      });
      setHistory(
        (result.data?.policy.history || []).slice().reverse()
      );
      setNotice(
        "Đã lưu chính sách. Các đơn hoàn tất trước đó được giữ nguyên cách tính điểm."
      );
      refresh();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Không lưu được cấu hình."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="loyalty-admin">
      <div className="loyalty-admin-intro">
        <div>
          <span className="loyalty-eyebrow">
            CHĂM SÓC KHÁCH HÀNG THÂN THIẾT
          </span>
          <h2>Điểm thưởng và voucher</h2>
          <p>
            Thiết lập cách tích điểm, quy đổi ưu đãi và theo dõi voucher đã phát
            hành.
          </p>
        </div>
        <span
          className={
            policy.active ? "loyalty-status is-active" : "loyalty-status"
          }
        >
          <span />
          {policy.active
            ? "Chương trình đang hoạt động"
            : "Chương trình đang tạm dừng"}
        </span>
      </div>

      <div className="loyalty-metrics">
        {[
          ["Tổng voucher", stats.total || 0],
          ["Còn hiệu lực", stats.available || 0],
          ["Đang giữ chỗ", stats.reserved || 0],
          ["Đã sử dụng", stats.used || 0]
        ].map(([label, value]) => (
          <article
            className="loyalty-metric"
            key={label}
          >
            <span>{label}</span>
            <strong>{value}</strong>
          </article>
        ))}
      </div>

      <form className="loyalty-policy-card" onSubmit={save}>
        <div className="loyalty-card-heading">
          <div>
            <h3>Chính sách áp dụng</h3>
            <p>Thay đổi chỉ áp dụng cho đơn hoàn tất sau thời điểm lưu.</p>
          </div>
          <label className="loyalty-switch">
            <input
              type="checkbox"
              checked={policy.active}
              onChange={(event) => update("active", event.target.checked)}
            />
            <span>{policy.active ? "Bật chương trình" : "Tạm dừng"}</span>
          </label>
        </div>

        <div className="loyalty-fields">
          <label>
            <span>Số tiền để nhận 1 điểm</span>
            <div className="loyalty-input-suffix">
              <input
                type="number"
                min={1000}
                max={100000000}
                step={1000}
                value={policy.pointsPerVnd}
                onChange={(event) =>
                  update("pointsPerVnd", Number(event.target.value))
                }
                required
              />
              <span>đồng</span>
            </div>
          </label>
          <label>
            <span>Điểm cần đổi voucher</span>
            <div className="loyalty-input-suffix">
              <input
                type="number"
                min={10}
                max={100000}
                value={policy.redemptionPoints}
                onChange={(event) =>
                  update("redemptionPoints", Number(event.target.value))
                }
                required
              />
              <span>điểm</span>
            </div>
          </label>
          <label>
            <span>Mức giảm voucher</span>
            <div className="loyalty-input-suffix">
              <input
                type="number"
                min={1}
                max={50}
                value={policy.voucherPercent}
                onChange={(event) =>
                  update("voucherPercent", Number(event.target.value))
                }
                required
              />
              <span>%</span>
            </div>
          </label>
          <label>
            <span>Mức giảm tối đa</span>
            <div className="loyalty-input-suffix">
              <input
                type="number"
                min={10000}
                max={100000000}
                step={10000}
                value={policy.voucherMaxDiscount}
                onChange={(event) =>
                  update("voucherMaxDiscount", Number(event.target.value))
                }
                required
              />
              <span>đồng</span>
            </div>
          </label>
          <label>
            <span>Thời hạn sử dụng</span>
            <div className="loyalty-input-suffix">
              <input
                type="number"
                min={1}
                max={365}
                value={policy.voucherValidityDays}
                onChange={(event) =>
                  update("voucherValidityDays", Number(event.target.value))
                }
                required
              />
              <span>ngày</span>
            </div>
          </label>
        </div>

        <div className="loyalty-preview">
          <strong>Ưu đãi khách nhận được</strong>
          <span>
            Tích 1 điểm / {money(policy.pointsPerVnd)} · Đổi{" "}
            {policy.redemptionPoints} điểm thành voucher giảm{" "}
            {policy.voucherPercent}%, tối đa {money(policy.voucherMaxDiscount)},
            dùng trong {policy.voucherValidityDays} ngày.
          </span>
        </div>
        {error && (
          <p
            className="loyalty-feedback is-error"
            role="alert"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            className="loyalty-feedback"
            role="status"
          >
            {notice}
          </p>
        )}
        <div className="loyalty-form-actions">
          <span>
            Lưu chính sách sẽ ghi lại người thực hiện và thời điểm thay đổi.
          </span>
          <button type="submit" disabled={saving}>
            {saving ? "Đang lưu…" : "Lưu chính sách"}
          </button>
        </div>
      </form>

      <section className="loyalty-vouchers">
        <div className="loyalty-card-heading">
          <div>
            <h3>Lịch sử thay đổi chính sách</h3>
            <p>
              Ghi nhận người thực hiện và cấu hình sau mỗi lần cập nhật.
            </p>
          </div>
        </div>
        {history.length === 0 ? (
          <div className="loyalty-empty">
            Chưa có lần thay đổi nào được ghi nhận.
          </div>
        ) : (
          <div className="loyalty-history-list">
            {history.slice(0, 8).map((change, index) => (
              <article
                className="loyalty-history-item"
                key={change.changedAt + index}
              >
                <span className="loyalty-history-dot" />
                <div>
                  <strong>
                    {change.to.active
                      ? "Chương trình bật / cập nhật"
                      : "Chương trình tạm dừng"}
                  </strong>
                  <p>
                    1 điểm / {money(change.to.pointsPerVnd)} · đổi{" "}
                    {change.to.redemptionPoints} điểm thành voucher{" "}
                    {change.to.voucherPercent}% · tối đa{" "}
                    {money(change.to.voucherMaxDiscount)}
                  </p>
                  <small>
                    {new Date(change.changedAt).toLocaleString("vi-VN")}
                    {change.actor
                      ? " · Người thực hiện: " + change.actor
                      : ""}
                  </small>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="loyalty-vouchers">
        <div className="loyalty-card-heading">
          <div>
            <h3>Voucher đã phát hành</h3>
            <p>
              Tối đa 500 voucher gần nhất. Việc dùng voucher được chốt theo
              trạng thái thanh toán đơn.
            </p>
          </div>
        </div>
        {vouchers.length === 0 ? (
          <div className="loyalty-empty">
            Chưa có voucher nào được phát hành.
          </div>
        ) : (
          <div className="loyalty-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mã voucher</th>
                  <th>Khách hàng</th>
                  <th>Ưu đãi</th>
                  <th>Điểm đổi</th>
                  <th>Hết hạn</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {vouchers.map((voucher) => (
                  <tr key={voucher.id}>
                    <td>
                      <strong>{voucher.code}</strong>
                    </td>
                    <td>
                      <strong>{voucher.customerName}</strong>
                      <small>{voucher.customerEmail}</small>
                    </td>
                    <td>
                      {voucher.percent}% · tối đa {money(voucher.maxDiscount)}
                    </td>
                    <td>
                      {voucher.pointsCost ?? defaults.redemptionPoints}
                    </td>
                    <td>
                      {new Date(voucher.expiresAt).toLocaleDateString("vi-VN")}
                    </td>
                    <td>
                      <span
                        className={"loyalty-voucher-state " + voucher.status}
                      >
                        {statusText[voucher.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <aside className="loyalty-guidance">
        <strong>Nguyên tắc tính điểm</strong>
        <p>
          Điểm được cộng sau khi đơn đã thanh toán và hoàn tất. Khoản hoàn tiền
          đã được xác nhận sẽ bị trừ khỏi số tiền tính điểm.
        </p>
        <p>
          Đơn đã hoàn tất giữ nguyên tỷ lệ tích điểm tại thời điểm áp dụng; khi
          tạm dừng, đơn mới hoàn tất không được cộng điểm.
        </p>
      </aside>
    </section>
  );
}
