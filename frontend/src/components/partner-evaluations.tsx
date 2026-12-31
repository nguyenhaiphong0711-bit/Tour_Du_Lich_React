"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type AssignmentOption = {
  id: string;
  partnerId: string;
  partnerName: string;
  tourId: string;
  tourName: string;
  service: string;
  serviceDate: string;
  isDemo: boolean;
};
type Evaluation = {
  id: string;
  assignmentId: string;
  partnerId: string;
  partnerName: string;
  partnerType: string;
  tourName?: string;
  tourId: string;
  service: string;
  serviceDate: string;
  quality: number;
  timeliness: number;
  cooperation: number;
  value: number;
  averageRating: number;
  note: string;
  version: number;
  isDemo: boolean;
};
type PartnerSummary = {
  partnerId: string;
  partnerName: string;
  evaluationCount: number;
  quality: number;
  timeliness: number;
  cooperation: number;
  value: number;
  averageRating: number;
};
type Result = {
  items: Evaluation[];
  partners: { id: string; name: string; type: string; status: string }[];
  availableAssignments: AssignmentOption[];
  summary: {
    total: number;
    quality: number;
    timeliness: number;
    cooperation: number;
    value: number;
    averageRating: number;
  };
  partnerSummary: PartnerSummary[];
  total: number;
  page: number;
  pageSize: number;
};
type Draft = {
  quality: number;
  timeliness: number;
  cooperation: number;
  value: number;
  note: string;
};

const emptyDraft = (): Draft => ({
  quality: 5,
  timeliness: 5,
  cooperation: 5,
  value: 5,
  note: ""
});
const dimensions = [
  ["quality", "Chất lượng dịch vụ"],
  ["timeliness", "Đúng cam kết thời gian"],
  ["cooperation", "Phối hợp xử lý"],
  ["value", "Giá trị so với chi phí"]
] as const;
const dateLabel = (value: string) =>
  new Date(value).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default function PartnerEvaluations() {
  const [data, setData] = useState<Result | null>(null);
  const [assignmentId, setAssignmentId] = useState("");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState<Evaluation | null>(null);
  const [partnerId, setPartnerId] = useState("");
  const [keyword, setKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(
    async (page = 1) => {
      const params = new URLSearchParams({ page: String(page) });
      if (partnerId) params.set("partnerId", partnerId);
      if (appliedKeyword) params.set("keyword", appliedKeyword);
      if (appliedFrom) params.set("from", appliedFrom);
      if (appliedTo) params.set("to", appliedTo);
      const result = await api<Result>(
        `/admin/business/partner-evaluations?${params}`
      );
      if (result.data) setData(result.data);
    },
    [appliedFrom, appliedKeyword, appliedTo, partnerId]
  );

  useEffect(() => {
    void load().catch((reason) =>
      setError(
        reason instanceof Error
          ? reason.message
          : "Không tải được đánh giá nhà cung cấp."
      )
    );
  }, [load]);

  const reset = () => {
    setEditing(null);
    setAssignmentId("");
    setDraft(emptyDraft());
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const path = editing
        ? `/admin/business/partner-evaluations/${editing.id}`
        : "/admin/business/partner-evaluations";
      await api(path, {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify({
          ...draft,
          ...(editing ? { version: editing.version } : { assignmentId })
        })
      });
      reset();
      await load();
      setNotice(editing ? "Đã cập nhật đánh giá." : "Đã lưu đánh giá dịch vụ.");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Không lưu được đánh giá."
      );
    } finally {
      setBusy(false);
    }
  };

  const edit = (item: Evaluation) => {
    setEditing(item);
    setAssignmentId(item.assignmentId);
    setDraft({
      quality: item.quality,
      timeliness: item.timeliness,
      cooperation: item.cooperation,
      value: item.value,
      note: item.note
    });
    setError("");
    setNotice("");
  };

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAppliedKeyword(keyword.trim());
    setAppliedFrom(from);
    setAppliedTo(to);
  };

  const changePage = (page: number) => {
    void load(page).catch((reason) =>
      setError(
        reason instanceof Error
          ? reason.message
          : "Không tải được trang đánh giá."
      )
    );
  };

  if (!data) {
    return (
      <section className="panel workflow-panel">
        <p role="status">{error || "Đang tải đánh giá nhà cung cấp…"}</p>
      </section>
    );
  }

  return (
    <section className="panel workflow-panel">
      <h2>Chất lượng dịch vụ nhà cung cấp</h2>
      <p>
        Đánh giá nội bộ theo từng phân công đã hoàn thành. Phản hồi khách hàng
        dành cho hướng dẫn viên được quản lý ở mục riêng.
      </p>
      <div className="business-row">
        <strong>{data.summary.total}</strong> đánh giá · Điểm bình quân{" "}
        <strong>{data.summary.averageRating.toFixed(2)}/5</strong>
      </div>

      <h3>Điểm theo nhà cung cấp</h3>
      {data.partnerSummary.length ? (
        data.partnerSummary.map((item) => (
          <article
            className="business-row"
            key={item.partnerId}
          >
            <strong>{item.partnerName}</strong> ·{" "}
            {item.averageRating.toFixed(2)}/5 · {item.evaluationCount} lượt
            <p>
              Chất lượng {item.quality.toFixed(1)} · Thời gian{" "}
              {item.timeliness.toFixed(1)} · Phối hợp{" "}
              {item.cooperation.toFixed(1)} · Giá trị {item.value.toFixed(1)}
            </p>
          </article>
        ))
      ) : (
        <p>Chưa có đánh giá để tổng hợp.</p>
      )}

      <h3>{editing ? "Sửa đánh giá nội bộ" : "Ghi nhận đánh giá"}</h3>
      <form
        className="business-form"
        onSubmit={(event) => void submit(event)}
      >
        {!editing && (
          <label>
            Phân công đã hoàn thành
            <select
              required
              value={assignmentId}
              onChange={(event) => setAssignmentId(event.target.value)}
            >
              <option value="">Chọn phân công</option>
              {data.availableAssignments.map((item) => (
                <option
                  value={item.id}
                  key={item.id}
                >
                  {item.partnerName} · {item.service} · {item.tourName} ·{" "}
                  {dateLabel(item.serviceDate)}
                </option>
              ))}
            </select>
          </label>
        )}
        {dimensions.map(([key, label]) => (
          <label key={key}>
            {label}
            <select
              value={draft[key]}
              onChange={(event) =>
                setDraft({ ...draft, [key]: Number(event.target.value) })
              }
            >
              {[5, 4, 3, 2, 1].map((score) => (
                <option
                  value={score}
                  key={score}
                >
                  {score} / 5
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Ghi chú nội bộ
          <textarea
            required
            minLength={5}
            maxLength={2000}
            rows={3}
            value={draft.note}
            onChange={(event) =>
              setDraft({ ...draft, note: event.target.value })
            }
          />
        </label>
        <button
          type="submit"
          disabled={busy || (!editing && !data.availableAssignments.length)}
        >
          {busy ? "Đang lưu…" : editing ? "Cập nhật đánh giá" : "Lưu đánh giá"}
        </button>
        {editing && (
          <button
            type="button"
            onClick={reset}
          >
            Hủy sửa
          </button>
        )}
      </form>
      {!editing && !data.availableAssignments.length && (
        <p>Chưa có phân công dịch vụ hoàn tất chưa được đánh giá.</p>
      )}
      {error && (
        <p
          role="alert"
          className="error"
        >
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}

      <h3>Lịch sử đánh giá</h3>
      <form
        className="business-form"
        onSubmit={search}
      >
        <label>
          Nhà cung cấp
          <select
            value={partnerId}
            onChange={(event) => setPartnerId(event.target.value)}
          >
            <option value="">Tất cả nhà cung cấp</option>
            {data.partners.map((item) => (
              <option
                value={item.id}
                key={item.id}
              >
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tìm theo tên dịch vụ hoặc tour
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            maxLength={100}
          />
        </label>
        <label>
          Từ ngày phục vụ
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          Đến ngày phục vụ
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        <button type="submit">Lọc</button>
      </form>
      {data.items.map((item) => (
        <article
          className="business-row"
          key={item.id}
        >
          <strong>{item.partnerName}</strong> · {item.averageRating.toFixed(1)}
          /5 · {dateLabel(item.serviceDate)}
          {item.isDemo && <span> · DỮ LIỆU DEMO</span>}
          <p>
            {item.service} · {item.tourName || item.tourId}
          </p>
          <p>
            Chất lượng {item.quality}/5 · Thời gian {item.timeliness}/5 · Phối
            hợp {item.cooperation}/5 · Giá trị {item.value}/5
          </p>
          <p>{item.note}</p>
          <button
            type="button"
            onClick={() => edit(item)}
          >
            Sửa đánh giá
          </button>
        </article>
      ))}
      {!data.items.length && <p>Không có đánh giá phù hợp bộ lọc.</p>}
      <div className="business-actions">
        <button
          type="button"
          disabled={data.page <= 1}
          onClick={() => changePage(data.page - 1)}
        >
          Trang trước
        </button>
        <span>
          Trang {data.page} · {data.total} đánh giá
        </span>
        <button
          type="button"
          disabled={data.page * data.pageSize >= data.total}
          onClick={() => changePage(data.page + 1)}
        >
          Trang sau
        </button>
      </div>
    </section>
  );
}
