"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, api } from "@/lib/api-client";

type PipelineStage =
  | "lead"
  | "contacted"
  | "qualified"
  | "proposal"
  | "won"
  | "lost";
type Quote = {
  id: string;
  tourId: string;
  tourName: string;
  departureId: string;
  departureDate: string;
  guests: number;
  unitPrice: number;
  total: number;
  note: string;
  status: string;
  validUntil: string;
  resultOrderId: string;
  version: number;
};
type Lead = {
  id: string;
  phone: string;
  name: string;
  notes: string;
  destinations: string;
  partySize: number;
  lostReason: string;
  convertedOrderId: string;
  followUpAt: string | null;
  followUpStatus: string;
  pipelineStage: PipelineStage;
  source: string;
  estimatedValue: number;
  owner: string;
  ownerName: string;
  latestQuote: Quote | null;
  version: number;
  pipelineHistory: { stage: string; actor: string; at: string | null }[];
};
type Owner = { id: string; name: string };
type DepartureOption = {
  id: string;
  date: string;
  priceAdult: number;
  stockAdult: number;
};
type TourOption = {
  id: string;
  name: string;
  managedDepartures: boolean;
  departureDate: string | null;
  priceAdult: number;
  stockAdult: number;
  locations: { id: string; name: string }[];
  departures: DepartureOption[];
};
type PipelineData = {
  items: Lead[];
  owners: Owner[];
  summary: {
    counts: Record<string, number>;
    total: number;
    estimatedValue: number;
    won: number;
    lost: number;
    conversionRate: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    pageCount: number;
  };
};
type LeadDraft = {
  name: string;
  source: string;
  destinations: string;
  partySize: number;
  notes: string;
  estimatedValue: number;
  pipelineStage: PipelineStage;
  lostReason: string;
  followUpAt: string;
  ownerId: string;
};

const stages: { id: PipelineStage; label: string }[] = [
  { id: "lead", label: "Khách mới" },
  { id: "contacted", label: "Đang tư vấn" },
  { id: "qualified", label: "Đang cân nhắc" },
  { id: "proposal", label: "Đã báo giá" },
  { id: "won", label: "Đặt tour" },
  { id: "lost", label: "Không thành công" }
];
const sources: { id: string; label: string }[] = [
  { id: "website", label: "Website" },
  { id: "form", label: "Biểu mẫu" },
  { id: "chat", label: "Chat" },
  { id: "phone", label: "Tổng đài" },
  { id: "referral", label: "Giới thiệu" },
  { id: "social", label: "Mạng xã hội" },
  { id: "direct", label: "Nhân viên nhập" },
  { id: "other", label: "Khác" }
];
const quoteStatuses: Record<string, string> = {
  draft: "Bản nháp",
  sent: "Đã gửi khách",
  accepted: "Khách đã đồng ý",
  rejected: "Khách từ chối",
  expired: "Hết hạn",
  converting: "Đang tạo đơn",
  converted: "Đã thành đơn"
};
const money = (value: number) =>
  new Intl.NumberFormat("vi-VN").format(value) + " đ";
const dateTime = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "Chưa đặt";
const dateOnly = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "medium"
      })
    : "Chưa chọn ngày";
const emptyDraft: LeadDraft = {
  name: "",
  source: "direct",
  destinations: "",
  partySize: 1,
  notes: "",
  estimatedValue: 0,
  pipelineStage: "lead",
  lostReason: "",
  followUpAt: "",
  ownerId: ""
};

export default function SalesPipeline() {
  const [data, setData] = useState<PipelineData | null>(null);
  const [options, setOptions] = useState<TourOption[]>([]);
  const [keyword, setKeyword] = useState("");
  const [stageFilter, setStageFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [view, setView] = useState<"board" | "table">("board");
  const [selected, setSelected] = useState<Lead | null>(null);
  const [draft, setDraft] = useState<LeadDraft>(emptyDraft);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [quoteTourId, setQuoteTourId] = useState("");
  const [quoteDepartureId, setQuoteDepartureId] = useState("");
  const [quoteLocationId, setQuoteLocationId] = useState("");
  const [quoteGuests, setQuoteGuests] = useState(1);
  const [quoteNote, setQuoteNote] = useState("");
  const [showQuoteForm, setShowQuoteForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (keyword.trim()) params.set("keyword", keyword.trim());
    if (stageFilter !== "all") params.set("stage", stageFilter);
    if (sourceFilter !== "all") params.set("source", sourceFilter);
    if (ownerFilter !== "all") params.set("owner", ownerFilter);
    const result = await api<PipelineData>(
      "/admin/operations/pipeline" +
        (params.size ? "?" + params.toString() : "")
    );
    setData(
      result.data || {
        items: [],
        owners: [],
        summary: {
          counts: {},
          total: 0,
          estimatedValue: 0,
          won: 0,
          lost: 0,
          conversionRate: 0
        },
        pagination: { page: 1, pageSize: 100, total: 0, pageCount: 0 }
      }
    );
  }, [keyword, stageFilter, sourceFilter, ownerFilter]);

  useEffect(() => {
    setLoading(true);
    setError("");
    void Promise.all([
      load(),
      api<{ tours: TourOption[] }>("/admin/operations/pipeline/options").then(
        (result) => setOptions(result.data?.tours || [])
      )
    ])
      .catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "Không tải được pipeline bán hàng."
        )
      )
      .finally(() => setLoading(false));
  }, [load]);

  const chosenTour = useMemo(
    () => options.find((tour) => tour.id === quoteTourId) || null,
    [options, quoteTourId]
  );
  const selectedLocation = useMemo(
    () =>
      chosenTour?.locations.find(
        (location) => location.id === quoteLocationId
      ) || null,
    [chosenTour, quoteLocationId]
  );
  const chosenDeparture = useMemo(
    () =>
      chosenTour?.departures.find(
        (departure) => departure.id === quoteDepartureId
      ) || null,
    [chosenTour, quoteDepartureId]
  );
  const quotePrice = chosenDeparture?.priceAdult ?? chosenTour?.priceAdult ?? 0;

  const mutate = async (task: () => Promise<void>, success: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await task();
      await load();
      setNotice(success);
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : reason instanceof Error
            ? reason.message
            : "Thao tác chưa hoàn tất."
      );
    } finally {
      setBusy(false);
    }
  };

  const openLead = (lead: Lead) => {
    setSelected(lead);
    setEditing(false);
    setDraft({
      name: lead.name,
      source: lead.source || "other",
      destinations: lead.destinations || "",
      partySize: lead.partySize || 1,
      notes: lead.notes || "",
      estimatedValue: lead.estimatedValue || 0,
      pipelineStage: lead.pipelineStage,
      lostReason: lead.lostReason || "",
      followUpAt: lead.followUpAt
        ? new Date(lead.followUpAt).toISOString().slice(0, 16)
        : "",
      ownerId: lead.owner || ""
    });
  };

  const saveLead = async (lead: Lead, next = draft) =>
    mutate(async () => {
      await api("/admin/operations/pipeline/" + lead.id, {
        method: "PUT",
        body: JSON.stringify({
          ...next,
          partySize: Number(next.partySize),
          estimatedValue: Number(next.estimatedValue),
          followUpAt: next.followUpAt
            ? new Date(next.followUpAt).toISOString()
            : null,
          version: lead.version
        })
      });
      setSelected({
        ...lead,
        ...next,
        owner: next.ownerId,
        version: lead.version + 1,
        followUpAt: next.followUpAt
          ? new Date(next.followUpAt).toISOString()
          : null
      });
      setEditing(false);
    }, "Đã cập nhật hồ sơ khách tiềm năng.");

  const createLead = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await mutate(async () => {
      await api("/admin/operations/pipeline", {
        method: "POST",
        body: JSON.stringify({
          phone: String(form.get("phone") || ""),
          name: String(form.get("name") || ""),
          source: String(form.get("source") || "direct"),
          destinations: String(form.get("destinations") || ""),
          partySize: Number(form.get("partySize") || 1),
          notes: String(form.get("notes") || ""),
          estimatedValue: Number(form.get("estimatedValue") || 0),
          followUpAt: form.get("followUpAt")
            ? new Date(String(form.get("followUpAt"))).toISOString()
            : null,
          ownerId: String(form.get("ownerId") || "")
        })
      });
      setCreating(false);
    }, "Đã thêm khách tiềm năng vào pipeline.");
  };

  const dropOnStage = (event: React.DragEvent, nextStage: PipelineStage) => {
    event.preventDefault();
    const leadId = event.dataTransfer.getData("text/plain");
    const lead = data?.items.find((item) => item.id === leadId);
    if (
      !lead ||
      ["won", "lost"].includes(nextStage) ||
      lead.pipelineStage === nextStage
    )
      return;
    const next: LeadDraft = {
      name: lead.name,
      source: lead.source,
      destinations: lead.destinations,
      partySize: lead.partySize,
      notes: lead.notes,
      estimatedValue: lead.estimatedValue,
      pipelineStage: nextStage,
      lostReason: "",
      followUpAt: lead.followUpAt
        ? new Date(lead.followUpAt).toISOString().slice(0, 16)
        : "",
      ownerId: lead.owner
    };
    void saveLead(lead, next);
  };

  const createQuote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    await mutate(async () => {
      const result = await api<{ quote: Quote }>(
        "/admin/operations/pipeline/" + selected.id + "/quotes",
        {
          method: "POST",
          body: JSON.stringify({
            tourId: quoteTourId,
            departureId: quoteDepartureId,
            locationFrom: quoteLocationId,
            guests: quoteGuests,
            note: quoteNote
          })
        }
      );
      setSelected({
        ...selected,
        latestQuote: result.data?.quote || selected.latestQuote
      });
      setShowQuoteForm(false);
      setQuoteNote("");
    }, "Đã lập báo giá nháp.");
  };

  const updateQuote = (
    lead: Lead,
    quote: Quote,
    status: "sent" | "accepted" | "rejected"
  ) =>
    mutate(
      async () => {
        const result = await api<{ quote: Quote }>(
          "/admin/operations/pipeline/" + lead.id + "/quotes/" + quote.id,
          {
            method: "PATCH",
            body: JSON.stringify({ status, version: quote.version })
          }
        );
        const changedStage =
          status === "sent" && lead.pipelineStage !== "proposal";
        setSelected({
          ...lead,
          latestQuote: result.data?.quote || quote,
          ...(changedStage
            ? {
                pipelineStage: "proposal" as const,
                version: lead.version + 1,
                pipelineHistory: [
                  {
                    stage: "proposal",
                    actor: "",
                    at: new Date().toISOString()
                  },
                  ...(lead.pipelineHistory || [])
                ]
              }
            : {})
        });
      },
      status === "sent"
        ? "Đã ghi nhận gửi báo giá."
        : status === "accepted"
          ? "Đã ghi nhận khách đồng ý báo giá."
          : "Đã ghi nhận khách từ chối báo giá."
    );

  const convertQuote = (lead: Lead, quote: Quote) =>
    mutate(async () => {
      const result = await api<{
        order: { id: string; code: string; total: number };
      }>(
        "/admin/operations/pipeline/" +
          lead.id +
          "/quotes/" +
          quote.id +
          "/convert",
        {
          method: "POST",
          body: JSON.stringify({
            paymentMethod: "money",
            note: quote.note || ""
          })
        }
      );
      setSelected(null);
      setNotice(
        "Đã tạo đơn " + (result.data?.order.code || "") + " từ báo giá."
      );
    }, "Đã tạo đơn từ báo giá.");

  const summary = data?.summary;
  return (
    <section className="panel workflow-panel sales-pipeline-panel">
      <header className="sales-pipeline-header">
        <div>
          <span className="receivables-eyebrow">
            KINH DOANH VÀ CHĂM SÓC KHÁCH
          </span>
          <h2>Sales Pipeline</h2>
          <p>
            Theo dõi khách tiềm năng từ lần tư vấn đầu tiên đến khi đặt tour.
          </p>
        </div>
        <button
          className="btn btn-primary"
          type="button"
          onClick={() => setCreating(!creating)}
        >
          {creating ? "Đóng biểu mẫu" : "Thêm khách tiềm năng"}
        </button>
      </header>

      <div className="sales-pipeline-metrics">
        <div>
          <strong>{summary?.total || 0}</strong>
          <span>Khách trong pipeline</span>
        </div>
        <div>
          <strong>{money(summary?.estimatedValue || 0)}</strong>
          <span>Giá trị dự kiến</span>
        </div>
        <div>
          <strong>{summary?.won || 0}</strong>
          <span>Đã đặt tour</span>
        </div>
        <div>
          <strong>{summary?.conversionRate || 0}%</strong>
          <span>Tỷ lệ chốt trên hồ sơ đã kết thúc</span>
        </div>
      </div>

      {creating && (
        <form
          className="sales-lead-create"
          onSubmit={(event) => void createLead(event)}
        >
          <h3>Thêm khách tiềm năng</h3>
          <label>
            Họ tên
            <input
              name="name"
              required
              minLength={2}
              maxLength={80}
            />
          </label>
          <label>
            Số điện thoại
            <input
              name="phone"
              required
              inputMode="tel"
              pattern="0[0-9]{9}"
              placeholder="0912345678"
            />
          </label>
          <label>
            Nguồn khách
            <select
              name="source"
              defaultValue="direct"
            >
              {sources.map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                >
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Điểm đến quan tâm
            <input
              name="destinations"
              maxLength={200}
              placeholder="Sapa, Đà Nẵng..."
            />
          </label>
          <label>
            Số khách
            <input
              name="partySize"
              type="number"
              min={1}
              max={100}
              defaultValue={1}
            />
          </label>
          <label>
            Ngân sách dự kiến
            <input
              name="estimatedValue"
              type="number"
              min={0}
              step={100000}
              defaultValue={0}
            />
          </label>
          <label>
            Nhân viên phụ trách
            <select
              name="ownerId"
              defaultValue=""
            >
              <option value="">Chưa phân công</option>
              {(data?.owners || []).map((owner) => (
                <option
                  key={owner.id}
                  value={owner.id}
                >
                  {owner.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Lịch gọi lại
            <input
              name="followUpAt"
              type="datetime-local"
            />
          </label>
          <label className="sales-lead-notes">
            Nhu cầu và ghi chú
            <textarea
              name="notes"
              rows={2}
              maxLength={4000}
            />
          </label>
          <button
            className="btn btn-primary"
            type="submit"
            disabled={busy}
          >
            Lưu khách
          </button>
        </form>
      )}

      {error && (
        <p
          className="alert alert-error"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="alert alert-success"
          role="status"
        >
          {notice}
        </p>
      )}

      <div className="sales-pipeline-toolbar">
        <label>
          Tìm khách
          <input
            value={keyword}
            maxLength={100}
            placeholder="Tên, điện thoại hoặc điểm đến"
            onChange={(event) => setKeyword(event.target.value)}
          />
        </label>
        <label>
          Giai đoạn
          <select
            value={stageFilter}
            onChange={(event) => setStageFilter(event.target.value)}
          >
            <option value="all">Tất cả</option>
            {stages.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Nguồn
          <select
            value={sourceFilter}
            onChange={(event) => setSourceFilter(event.target.value)}
          >
            <option value="all">Tất cả</option>
            {sources.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Phụ trách
          <select
            value={ownerFilter}
            onChange={(event) => setOwnerFilter(event.target.value)}
          >
            <option value="all">Tất cả nhân viên</option>
            <option value="unassigned">Chưa phân công</option>
            {(data?.owners || []).map((owner) => (
              <option
                key={owner.id}
                value={owner.id}
              >
                {owner.name}
              </option>
            ))}
          </select>
        </label>
        <div
          className="sales-pipeline-view-switch"
          role="group"
          aria-label="Kiểu hiển thị"
        >
          <button
            type="button"
            className={view === "board" ? "active" : ""}
            onClick={() => setView("board")}
          >
            Kanban
          </button>
          <button
            type="button"
            className={view === "table" ? "active" : ""}
            onClick={() => setView("table")}
          >
            Bảng
          </button>
        </div>
      </div>

      {loading ? (
        <p className="muted">Đang tải pipeline...</p>
      ) : view === "board" ? (
        <div className="sales-pipeline-board">
          {stages.map((stage) => (
            <section
              key={stage.id}
              className="sales-pipeline-column"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => dropOnStage(event, stage.id)}
            >
              <header>
                <h3>{stage.label}</h3>
                <span>{summary?.counts[stage.id] || 0}</span>
              </header>
              {data?.items
                .filter((lead) => lead.pipelineStage === stage.id)
                .map((lead) => (
                  <button
                    key={lead.id}
                    className="sales-pipeline-card"
                    type="button"
                    draggable={!["won", "lost"].includes(lead.pipelineStage)}
                    onDragStart={(event) =>
                      event.dataTransfer.setData("text/plain", lead.id)
                    }
                    onClick={() => openLead(lead)}
                  >
                    <strong>{lead.name}</strong>
                    <span>{lead.phone}</span>
                    <span>
                      {lead.destinations || "Chưa ghi điểm đến"} ·{" "}
                      {lead.partySize} khách
                    </span>
                    <span>Phụ trách: {lead.ownerName || "Chưa phân công"}</span>
                    {lead.followUpAt && (
                      <span className="sales-followup">
                        Gọi lại: {dateTime(lead.followUpAt)}
                      </span>
                    )}
                    <small>{money(lead.estimatedValue || 0)}</small>
                  </button>
                ))}
            </section>
          ))}
        </div>
      ) : (
        <div className="sales-pipeline-table-wrap">
          <table className="sales-pipeline-table">
            <thead>
              <tr>
                <th>Khách hàng</th>
                <th>Điểm đến / số khách</th>
                <th>Giai đoạn</th>
                <th>Nhân viên</th>
                <th>Gọi lại</th>
                <th>Giá trị dự kiến</th>
                <th>Báo giá gần nhất</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((lead) => (
                <tr
                  key={lead.id}
                  onClick={() => openLead(lead)}
                >
                  <td>
                    <strong>{lead.name}</strong>
                    <br />
                    {lead.phone}
                  </td>
                  <td>
                    {lead.destinations || "—"} / {lead.partySize}
                  </td>
                  <td>
                    {
                      stages.find((item) => item.id === lead.pipelineStage)
                        ?.label
                    }
                  </td>
                  <td>{lead.ownerName}</td>
                  <td>{dateTime(lead.followUpAt)}</td>
                  <td>{money(lead.estimatedValue || 0)}</td>
                  <td>
                    {lead.latestQuote
                      ? quoteStatuses[lead.latestQuote.status] ||
                        lead.latestQuote.status
                      : "Chưa lập"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data?.items.length && (
            <p className="muted">Chưa có khách phù hợp bộ lọc.</p>
          )}
        </div>
      )}

      {selected && (
        <div
          className="sales-lead-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <section
            className="sales-lead-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sales-lead-title"
          >
            <header>
              <div>
                <span className="receivables-eyebrow">
                  HỒ SƠ KHÁCH TIỀM NĂNG
                </span>
                <h2 id="sales-lead-title">{selected.name}</h2>
                <p>{selected.phone}</p>
              </div>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setSelected(null)}
              >
                Đóng
              </button>
            </header>
            {editing ? (
              <form
                className="sales-lead-edit"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveLead(selected);
                }}
              >
                <label>
                  Họ tên
                  <input
                    value={draft.name}
                    required
                    maxLength={80}
                    onChange={(event) =>
                      setDraft({ ...draft, name: event.target.value })
                    }
                  />
                </label>
                <label>
                  Nguồn khách
                  <select
                    value={draft.source}
                    onChange={(event) =>
                      setDraft({ ...draft, source: event.target.value })
                    }
                  >
                    {sources.map((item) => (
                      <option
                        key={item.id}
                        value={item.id}
                      >
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Giai đoạn
                  <select
                    value={draft.pipelineStage}
                    disabled={selected.pipelineStage === "won"}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        pipelineStage: event.target.value as PipelineStage
                      })
                    }
                  >
                    {stages
                      .filter((item) => item.id !== "won")
                      .map((item) => (
                        <option
                          key={item.id}
                          value={item.id}
                        >
                          {item.label}
                        </option>
                      ))}
                  </select>
                </label>
                {draft.pipelineStage === "lost" && (
                  <label>
                    Lý do mất khách
                    <textarea
                      required
                      value={draft.lostReason}
                      maxLength={1000}
                      onChange={(event) =>
                        setDraft({ ...draft, lostReason: event.target.value })
                      }
                    />
                  </label>
                )}
                <label>
                  Điểm đến quan tâm
                  <input
                    value={draft.destinations}
                    maxLength={200}
                    onChange={(event) =>
                      setDraft({ ...draft, destinations: event.target.value })
                    }
                  />
                </label>
                <label>
                  Số khách
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={draft.partySize}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        partySize: Number(event.target.value)
                      })
                    }
                  />
                </label>
                <label>
                  Ngân sách dự kiến
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={draft.estimatedValue}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        estimatedValue: Number(event.target.value)
                      })
                    }
                  />
                </label>
                <label>
                  Nhân viên phụ trách
                  <select
                    value={draft.ownerId}
                    onChange={(event) =>
                      setDraft({ ...draft, ownerId: event.target.value })
                    }
                  >
                    <option value="">Chưa phân công</option>
                    {(data?.owners || []).map((owner) => (
                      <option
                        key={owner.id}
                        value={owner.id}
                      >
                        {owner.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Lịch gọi lại
                  <input
                    type="datetime-local"
                    value={draft.followUpAt}
                    onChange={(event) =>
                      setDraft({ ...draft, followUpAt: event.target.value })
                    }
                  />
                </label>
                <label className="sales-lead-notes">
                  Nhu cầu và ghi chú
                  <textarea
                    rows={3}
                    maxLength={4000}
                    value={draft.notes}
                    onChange={(event) =>
                      setDraft({ ...draft, notes: event.target.value })
                    }
                  />
                </label>
                <div className="sales-lead-actions">
                  <button
                    className="btn btn-primary"
                    type="submit"
                    disabled={busy}
                  >
                    Lưu thay đổi
                  </button>
                  <button
                    className="btn btn-outline"
                    type="button"
                    onClick={() => setEditing(false)}
                  >
                    Hủy
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="sales-lead-summary">
                  <p>
                    <strong>Giai đoạn:</strong>{" "}
                    {
                      stages.find((item) => item.id === selected.pipelineStage)
                        ?.label
                    }
                  </p>
                  <p>
                    <strong>Quan tâm:</strong>{" "}
                    {selected.destinations || "Chưa ghi nhận"} ·{" "}
                    {selected.partySize} khách
                  </p>
                  <p>
                    <strong>Nguồn:</strong>{" "}
                    {sources.find((item) => item.id === selected.source)
                      ?.label || selected.source}
                  </p>
                  <p>
                    <strong>Phụ trách:</strong> {selected.ownerName}
                  </p>
                  <p>
                    <strong>Gọi lại:</strong> {dateTime(selected.followUpAt)}
                  </p>
                  <p>
                    <strong>Ngân sách:</strong>{" "}
                    {money(selected.estimatedValue || 0)}
                  </p>
                  {selected.lostReason && (
                    <p>
                      <strong>Lý do mất khách:</strong> {selected.lostReason}
                    </p>
                  )}
                  {selected.notes && (
                    <p>
                      <strong>Ghi chú:</strong> {selected.notes}
                    </p>
                  )}
                </div>
                <div className="sales-lead-actions">
                  <button
                    className="btn btn-outline"
                    type="button"
                    onClick={() => setEditing(true)}
                  >
                    Chỉnh hồ sơ
                  </button>
                  {!["won", "lost"].includes(selected.pipelineStage) && (
                    <button
                      className="btn btn-primary"
                      type="button"
                      onClick={() => setShowQuoteForm(!showQuoteForm)}
                    >
                      Lập báo giá
                    </button>
                  )}
                </div>
              </>
            )}
            {showQuoteForm && (
              <form
                className="sales-quote-form"
                onSubmit={(event) => void createQuote(event)}
              >
                <h3>Báo giá tour</h3>
                <label>
                  Tour
                  <select
                    required
                    value={quoteTourId}
                    onChange={(event) => {
                      setQuoteTourId(event.target.value);
                      setQuoteDepartureId("");
                      setQuoteLocationId("");
                    }}
                  >
                    <option value="">Chọn tour</option>
                    {options.map((tour) => (
                      <option
                        key={tour.id}
                        value={tour.id}
                      >
                        {tour.name}
                      </option>
                    ))}
                  </select>
                </label>
                {chosenTour?.managedDepartures && (
                  <label>
                    Lịch khởi hành
                    <select
                      required
                      value={quoteDepartureId}
                      onChange={(event) =>
                        setQuoteDepartureId(event.target.value)
                      }
                    >
                      <option value="">Chọn lịch</option>
                      {chosenTour.departures.map((departure) => (
                        <option
                          key={departure.id}
                          value={departure.id}
                          disabled={departure.stockAdult < quoteGuests}
                        >
                          {dateOnly(departure.date)} · còn{" "}
                          {departure.stockAdult} chỗ ·{" "}
                          {money(departure.priceAdult)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Điểm khởi hành
                  <select
                    required
                    value={quoteLocationId}
                    onChange={(event) => setQuoteLocationId(event.target.value)}
                  >
                    <option value="">Chọn điểm</option>
                    {chosenTour?.locations.map((location) => (
                      <option
                        key={location.id}
                        value={location.id}
                      >
                        {location.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Số khách
                  <input
                    required
                    type="number"
                    min={1}
                    max={100}
                    value={quoteGuests}
                    onChange={(event) =>
                      setQuoteGuests(Number(event.target.value))
                    }
                  />
                </label>
                <label>
                  Ghi chú báo giá
                  <textarea
                    maxLength={1000}
                    value={quoteNote}
                    onChange={(event) => setQuoteNote(event.target.value)}
                  />
                </label>
                <p className="sales-quote-total">
                  Tạm tính hiện tại: {money(quotePrice * quoteGuests)} · Báo giá
                  không giữ chỗ.
                </p>
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={
                    busy ||
                    !chosenTour ||
                    !selectedLocation ||
                    (chosenTour.managedDepartures && !chosenDeparture)
                  }
                >
                  Tạo báo giá nháp
                </button>
              </form>
            )}
            <section className="sales-quote-current">
              <h3>Báo giá gần nhất</h3>
              {selected.latestQuote ? (
                <>
                  <p>
                    <strong>{selected.latestQuote.tourName}</strong> ·{" "}
                    {selected.latestQuote.guests} khách
                  </p>
                  <p>
                    {money(selected.latestQuote.total)} · Hạn đến{" "}
                    {dateOnly(selected.latestQuote.validUntil)}
                  </p>
                  <p>
                    Trạng thái:{" "}
                    {quoteStatuses[selected.latestQuote.status] ||
                      selected.latestQuote.status}
                  </p>
                  <div className="sales-lead-actions">
                    {selected.latestQuote.status === "draft" && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={busy}
                        onClick={() =>
                          updateQuote(selected, selected.latestQuote!, "sent")
                        }
                      >
                        Đánh dấu đã gửi
                      </button>
                    )}
                    {selected.latestQuote.status === "sent" && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busy}
                          onClick={() =>
                            updateQuote(
                              selected,
                              selected.latestQuote!,
                              "accepted"
                            )
                          }
                        >
                          Khách đồng ý
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline"
                          disabled={busy}
                          onClick={() =>
                            updateQuote(
                              selected,
                              selected.latestQuote!,
                              "rejected"
                            )
                          }
                        >
                          Khách từ chối
                        </button>
                      </>
                    )}
                    {selected.latestQuote.status === "accepted" && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy}
                        onClick={() =>
                          convertQuote(selected, selected.latestQuote!)
                        }
                      >
                        Tạo đơn đặt tour
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className="muted">Chưa có báo giá.</p>
              )}
            </section>
            <section className="sales-lead-history">
              <h3>Lịch sử giai đoạn</h3>
              {selected.pipelineHistory?.length ? (
                selected.pipelineHistory.map((event, index) => (
                  <p key={event.stage + event.at + index}>
                    {stages.find((item) => item.id === event.stage)?.label ||
                      event.stage}{" "}
                    · {dateTime(event.at)}
                  </p>
                ))
              ) : (
                <p className="muted">Chưa có thay đổi giai đoạn.</p>
              )}
            </section>
          </section>
        </div>
      )}
    </section>
  );
}
