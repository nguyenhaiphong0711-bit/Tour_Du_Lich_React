"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";

type WaitlistItem = {
  id: string;
  tourName: string;
  departureDate: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  partySize: number;
  status: string;
  statusName: string;
  offerExpiresAt: string | null;
  offerUnitPrice: number;
  isDemo: boolean;
  version: number;
  createdAt: string;
};
type WaitlistResult = {
  items: WaitlistItem[];
  counts: Record<string, number>;
  total: number;
  page: number;
  pageSize: number;
};
const labels: Record<string, string> = {
  waiting: "Đang chờ",
  offered: "Đang giữ chỗ",
  confirming: "Đang xác nhận",
  contacted: "Đã liên hệ",
  booked: "Đã đặt tour",
  cancelled: "Đã hủy",
  expired: "Đã hết hạn"
};
const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "Chưa chọn lịch cụ thể";

export default function WaitlistAdmin() {
  const [data, setData] = useState<WaitlistResult>({
    items: [],
    counts: {},
    total: 0,
    page: 1,
    pageSize: 30
  });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), status });
    if (appliedKeyword) params.set("keyword", appliedKeyword);
    const result = await api<WaitlistResult>(
      "/admin/business/waitlist?" + params.toString()
    );
    setData(
      result.data || {
        items: [],
        counts: {},
        total: 0,
        page,
        pageSize: 30
      }
    );
  }, [page, status, appliedKeyword]);

  useEffect(() => {
    setLoading(true);
    setError("");
    void load()
      .catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "Không tải được danh sách chờ."
        )
      )
      .finally(() => setLoading(false));
  }, [load]);

  const update = async (item: WaitlistItem, next: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/admin/business/waitlist/" + item.id, {
        method: "PATCH",
        body: JSON.stringify({ status: next, version: item.version })
      });
      setNotice(
        next === "contacted"
          ? "Đã ghi nhận liên hệ và tạo thông báo trong tài khoản khách."
          : "Đã cập nhật trạng thái hồ sơ chờ."
      );
      await load();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Không cập nhật được hồ sơ."
      );
    } finally {
      setBusy(false);
    }
  };

  const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));
  return (
    <section className="panel workflow-panel tour-waitlist-panel">
      <header>
        <span className="receivables-eyebrow">ĐIỀU HÀNH BÁN TOUR</span>
        <h2>Danh sách chờ chỗ</h2>
        <p>
          Liên hệ lần lượt khách đang chờ lịch có đủ chỗ và theo dõi kết quả.
        </p>
      </header>

      <div className="tour-waitlist-metrics">
        {Object.entries(labels).map(([key, label]) => (
          <div key={key}>
            <strong>{data.counts[key] || 0}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>

      <div className="tour-waitlist-filters">
        <label>
          Tìm tour hoặc khách
          <input
            value={keyword}
            maxLength={100}
            placeholder="Tên, email hoặc số điện thoại"
            onChange={(event) => setKeyword(event.target.value)}
          />
        </label>
        <label>
          Trạng thái
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">Tất cả trạng thái</option>
            {Object.entries(labels).map(([key, label]) => (
              <option
                key={key}
                value={key}
              >
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn btn-outline"
          type="button"
          onClick={() => {
            setAppliedKeyword(keyword.trim());
            setPage(1);
          }}
        >
          Tìm kiếm
        </button>
      </div>

      {error && (
        <p
          className="complaint-error"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="complaint-success"
          role="status"
        >
          {notice}
        </p>
      )}
      {loading ? (
        <p role="status">Đang tải danh sách chờ...</p>
      ) : data.items.length === 0 ? (
        <p className="complaint-empty">Chưa có hồ sơ chờ theo bộ lọc.</p>
      ) : (
        <div className="tour-waitlist-list">
          {data.items.map((item) => (
            <article
              key={item.id}
              className="tour-waitlist-card"
            >
              <div className="tour-waitlist-card-heading">
                <div>
                  <span className="receivables-eyebrow">
                    {item.isDemo ? "DỮ LIỆU MẪU · " : ""}
                    {item.partySize} khách · Đăng ký{" "}
                    {formatDate(item.createdAt)}
                  </span>
                  <h3>{item.tourName}</h3>
                  <p>Khởi hành: {formatDate(item.departureDate)}</p>
                </div>
                <span className={"complaint-status is-" + item.status}>
                  {item.statusName || labels[item.status]}
                </span>
              </div>
              <div className="tour-waitlist-contact">
                <strong>{item.customerName}</strong>
                <span>{item.customerPhone || "Chưa có số điện thoại"}</span>
                <span>{item.customerEmail}</span>
              </div>
              {item.status === "offered" && item.offerExpiresAt && (
                <p className="tour-waitlist-offer">
                  Đang giữ {item.partySize} chỗ đến{" "}
                  {formatDate(item.offerExpiresAt)}
                  {item.offerUnitPrice
                    ? " · " +
                      new Intl.NumberFormat("vi-VN").format(
                        item.offerUnitPrice * item.partySize
                      ) +
                      " đ"
                    : ""}
                </p>
              )}
              <div className="tour-waitlist-actions">
                {item.status === "waiting" && (
                  <>
                    <button
                      disabled={busy}
                      onClick={() => void update(item, "contacted")}
                    >
                      Đã liên hệ
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => void update(item, "expired")}
                    >
                      Hết hạn
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => void update(item, "cancelled")}
                    >
                      Hủy hồ sơ
                    </button>
                  </>
                )}
                {item.status === "contacted" && (
                  <>
                    <button
                      disabled={busy}
                      onClick={() => void update(item, "booked")}
                    >
                      Đã đặt tour
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => void update(item, "waiting")}
                    >
                      Đưa lại vào hàng chờ
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => void update(item, "expired")}
                    >
                      Hết hạn
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => void update(item, "cancelled")}
                    >
                      Đóng hồ sơ
                    </button>
                  </>
                )}
                {item.status === "offered" && (
                  <button
                    disabled={busy}
                    onClick={() => void update(item, "cancelled")}
                  >
                    Hủy giữ chỗ và chuyển lượt
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <footer className="complaint-pagination">
        <span>
          {data.total} hồ sơ · Trang {page} / {pageCount}
        </span>
        <div>
          <button
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => current - 1)}
          >
            Trang trước
          </button>
          <button
            disabled={page >= pageCount || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            Trang sau
          </button>
        </div>
      </footer>
    </section>
  );
}
