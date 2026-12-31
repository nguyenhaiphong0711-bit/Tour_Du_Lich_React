"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type Followup = {
  phone: string;
  name: string;
  followUpAt: string | null;
  followUpStatus: "pending" | "done" | "none";
  pipelineStage: string;
  lastContactAt: string | null;
  overdue: boolean;
  isDemo: boolean;
  version: number;
};

type FollowupData = {
  items: Followup[];
  counts: {
    due: number;
    upcoming: number;
    done: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    pageCount: number;
  };
};

const blankData: FollowupData = {
  items: [],
  counts: { due: 0, upcoming: 0, done: 0 },
  pagination: { page: 1, pageSize: 20, total: 0, pageCount: 0 }
};

const stageNames: Record<string, string> = {
  lead: "Tiềm năng",
  contacted: "Đã liên hệ",
  qualified: "Đủ điều kiện",
  proposal: "Đã tư vấn",
  won: "Đã đặt tour",
  lost: "Không tiếp tục"
};

const dateInputValue = (value: string | null) => {
  if (!value) {
    return "";
  }
  return new Date(value).toLocaleDateString("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh"
  });
};

const dateLabel = (value: string | null) => {
  if (!value) {
    return "Chưa đặt lịch";
  }
  return new Date(value).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh"
  });
};

const statusLabel = (item: Followup, status: string) => {
  if (item.isDemo) {
    return "Dữ liệu mẫu";
  }
  if (item.followUpStatus === "done") {
    return "Đã liên hệ";
  }
  if (item.overdue) {
    return "Quá hạn";
  }
  return status === "due" ? "Đến hạn" : "Sắp tới";
};

const statusClass = (item: Followup) => {
  if (item.isDemo) {
    return "is-demo";
  }
  return item.overdue ? "is-overdue" : "";
};

export default function CustomerFollowups() {
  const [data, setData] = useState(blankData);
  const [status, setStatus] = useState("due");
  const [keyword, setKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [showDemo, setShowDemo] = useState(false);
  const [page, setPage] = useState(1);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [busyPhone, setBusyPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({
        status,
        page: String(page),
        includeDemo: showDemo ? "1" : "0"
      });
      if (appliedKeyword) query.set("keyword", appliedKeyword);
      const result = await api<FollowupData>(
        "/admin/operations/followups?" + query.toString()
      );
      const next = result.data || blankData;
      const pageCount = Math.max(1, next.pagination.pageCount);
      if (page > pageCount) {
        setPage(pageCount);
        return;
      }
      setData(next);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không tải được lịch gọi."
      );
    } finally {
      setLoading(false);
    }
  }, [appliedKeyword, page, showDemo, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setAppliedKeyword(keyword.trim());
  };

  const update = async (item: Followup, action: "complete" | "reschedule") => {
    const followUpAt = dates[item.phone] || dateInputValue(item.followUpAt);
    if (action === "reschedule" && !followUpAt) {
      setError("Chọn ngày hẹn mới trước khi dời lịch.");
      return;
    }
    setBusyPhone(item.phone);
    setError("");
    setNotice("");
    try {
      await api(
        "/admin/operations/followups/" + encodeURIComponent(item.phone),
        {
          method: "PATCH",
          body: JSON.stringify({
            action,
            version: item.version,
            ...(action === "reschedule"
              ? { followUpAt: `${followUpAt}T23:59:00+07:00` }
              : {})
          })
        }
      );
      setNotice(
        action === "complete" ? "Đã ghi nhận cuộc gọi." : "Đã dời lịch gọi."
      );
      await load();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Không cập nhật được lịch gọi."
      );
    } finally {
      setBusyPhone("");
    }
  };

  return (
    <section className="customer-followup-panel">
      <header className="customer-followup-heading">
        <div>
          <h2>Hàng đợi lịch gọi lại</h2>
          <p>Ưu tiên khách đến hạn, ghi nhận kết quả và đặt lịch tiếp theo.</p>
        </div>
        <span>{data.pagination.total} khách trong bộ lọc</span>
      </header>

      <div className="customer-followup-metrics">
        <button
          type="button"
          className={status === "due" ? "active" : ""}
          aria-pressed={status === "due"}
          onClick={() => {
            setStatus("due");
            setPage(1);
          }}
        >
          <strong>{data.counts.due}</strong>
          <span>Đến hạn</span>
        </button>
        <button
          type="button"
          className={status === "upcoming" ? "active" : ""}
          aria-pressed={status === "upcoming"}
          onClick={() => {
            setStatus("upcoming");
            setPage(1);
          }}
        >
          <strong>{data.counts.upcoming}</strong>
          <span>Sắp tới</span>
        </button>
        <button
          type="button"
          className={status === "done" ? "active" : ""}
          aria-pressed={status === "done"}
          onClick={() => {
            setStatus("done");
            setPage(1);
          }}
        >
          <strong>{data.counts.done}</strong>
          <span>Đã liên hệ</span>
        </button>
      </div>

      <form
        className="customer-followup-search"
        onSubmit={search}
      >
        <label>
          Tìm theo tên hoặc số điện thoại
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            maxLength={100}
            placeholder="Nhập tên khách hoặc số điện thoại"
          />
        </label>
        <button type="submit">Tìm lịch gọi</button>
        {appliedKeyword && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setKeyword("");
              setAppliedKeyword("");
              setPage(1);
            }}
          >
            Xóa tìm kiếm
          </button>
        )}
        <label className="customer-followup-demo-toggle">
          <input
            type="checkbox"
            checked={showDemo}
            onChange={(event) => {
              setShowDemo(event.target.checked);
              setPage(1);
            }}
          />
          Hiện hồ sơ mẫu (chỉ xem)
        </label>
      </form>
      <p className="customer-followup-note">
        Số đếm chỉ tính lịch của khách thật. Hồ sơ mẫu chỉ dùng để xem giao diện
        và không thể cập nhật.
      </p>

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
      {loading ? (
        <p className="customer-followup-empty">Đang tải lịch gọi…</p>
      ) : data.items.length ? (
        <div className="customer-followup-list">
          {data.items.map((item) => (
            <article
              className="customer-followup-card"
              key={item.phone}
            >
              <div className="customer-followup-card-info">
                <div>
                  <h3>{item.name || "Khách hàng"}</h3>
                  <a href={`tel:${item.phone}`}>{item.phone}</a>
                </div>
                <span className={statusClass(item)}>
                  {statusLabel(item, status)}
                </span>
              </div>
              <p>
                Hẹn gọi: <strong>{dateLabel(item.followUpAt)}</strong>
                <span> · {stageNames[item.pipelineStage] || "Tiềm năng"}</span>
              </p>
              {item.lastContactAt && (
                <small>Liên hệ gần nhất: {dateLabel(item.lastContactAt)}</small>
              )}
              {item.isDemo ? (
                <p className="customer-followup-demo-note">
                  Hồ sơ mẫu ở chế độ chỉ xem.
                </p>
              ) : (
                <div className="customer-followup-actions">
                  <label>
                    Ngày hẹn mới
                    <input
                      type="date"
                      min={dateInputValue(new Date().toISOString())}
                      value={
                        dates[item.phone] ?? dateInputValue(item.followUpAt)
                      }
                      onChange={(event) =>
                        setDates({ ...dates, [item.phone]: event.target.value })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busyPhone === item.phone}
                    onClick={() => void update(item, "reschedule")}
                  >
                    {busyPhone === item.phone ? "Đang lưu…" : "Dời lịch"}
                  </button>
                  {item.followUpStatus === "pending" && (
                    <button
                      type="button"
                      className="primary"
                      disabled={busyPhone === item.phone}
                      onClick={() => void update(item, "complete")}
                    >
                      Đã gọi khách
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="customer-followup-empty">
          Không có lịch gọi trong bộ lọc này.
        </p>
      )}

      {data.pagination.pageCount > 1 && (
        <div className="customer-followup-pagination">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage(page - 1)}
          >
            Trước
          </button>
          <span>
            Trang {page} / {data.pagination.pageCount}
          </span>
          <button
            type="button"
            disabled={page >= data.pagination.pageCount || loading}
            onClick={() => setPage(page + 1)}
          >
            Sau
          </button>
        </div>
      )}
    </section>
  );
}
