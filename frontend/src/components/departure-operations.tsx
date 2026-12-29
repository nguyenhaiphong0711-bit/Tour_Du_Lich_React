"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type ChecklistItem = { key: string; label: string; done: boolean };
type Incident = {
  _id: string;
  title: string;
  description: string;
  priority: "low" | "normal" | "high";
  status: "open" | "resolved";
  resolution: string;
  assignedTo: string;
};
type Operations = {
  status:
    | "planned"
    | "preparing"
    | "ready"
    | "in-progress"
    | "completed"
    | "closed";
  checklist: ChecklistItem[];
  incidents: Incident[];
  itineraryChanges: { _id: string; summary: string; reason: string }[];
  closeSummary?: string;
  settlement?: Settlement;
};
type Settlement = {
  status: "preview" | "confirmed";
  orderCount: number;
  grossRevenue: number;
  allocatedDiscount: number;
  refunded: number;
  revenue: number;
  expenseCount: number;
  plannedExpenses: number;
  actualExpenses: number;
  profit: number;
  notes?: string;
};
type DepartureRow = {
  id: string;
  departureDate: string;
  tourName: string;
  operations: Operations;
};
type Data = { departures: DepartureRow[] };

const statusLabels: Record<Operations["status"], string> = {
  planned: "Đã lên lịch",
  preparing: "Đang chuẩn bị",
  ready: "Sẵn sàng khởi hành",
  "in-progress": "Đang thực hiện",
  completed: "Đã hoàn thành",
  closed: "Đã chốt chuyến"
};
const nextStatus: Partial<Record<Operations["status"], Operations["status"]>> =
  {
    planned: "preparing",
    preparing: "ready",
    ready: "in-progress",
    "in-progress": "completed",
    completed: "closed"
  };
const displayDate = (value: string) =>
  new Date(value).toLocaleDateString("vi-VN", { timeZone: "UTC" });

export default function DepartureOperations({
  canSettleFinance,
  canManageOperations
}: {
  canSettleFinance: boolean;
  canManageOperations: boolean;
}) {
  const [rows, setRows] = useState<DepartureRow[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [incidentTitle, setIncidentTitle] = useState("");
  const [incidentDescription, setIncidentDescription] = useState("");
  const [incidentPriority, setIncidentPriority] = useState("normal");
  const [incidentAssignee, setIncidentAssignee] = useState("");
  const [changeSummary, setChangeSummary] = useState("");
  const [changeReason, setChangeReason] = useState("");
  const [closeSummary, setCloseSummary] = useState("");
  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [settlementNotes, setSettlementNotes] = useState("");
  const [exporting, setExporting] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = async (message = "") => {
    const endpoint = canManageOperations
      ? "/admin/departure-operations/list"
      : "/admin/departure-settlement/list";
    const result = await api<Data>(endpoint);
    setRows(result.data?.departures || []);
    if (message) setNotice(message);
  };

  useEffect(() => {
    void refresh().catch((loadError: unknown) => {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không tải được lịch điều hành."
      );
    });
  }, [canManageOperations]);

  const update = async (
    path: string,
    method: string,
    body: Record<string, unknown>,
    message: string
  ) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(path, { method, body: JSON.stringify(body) });
      await refresh(message);
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Không lưu được thay đổi."
      );
    } finally {
      setBusy(false);
    }
  };

  const submitIncident = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    await update(
      `/admin/departure-operations/${selected.id}/incidents`,
      "POST",
      {
        title: incidentTitle,
        description: incidentDescription,
        priority: incidentPriority,
        assignedTo: incidentAssignee
      },
      "Đã ghi nhận sự cố."
    );
    setIncidentTitle("");
    setIncidentDescription("");
    setIncidentAssignee("");
  };

  const selected = rows.find((row) => row.id === selectedId) || rows[0];
  const operation = selected?.operations;
  const next = operation ? nextStatus[operation.status] : undefined;

  useEffect(() => {
    setSettlement(selected?.operations.settlement || null);
  }, [selected?.id, selected?.operations.settlement]);

  const previewSettlement = async () => {
    if (!selected) return;
    setError("");
    try {
      const result = await api<{ settlement: Settlement }>(
        `/admin/departure-settlement/${selected.id}`
      );
      setSettlement(result.data?.settlement || null);
    } catch (previewError) {
      setError(
        previewError instanceof Error
          ? previewError.message
          : "Không tải được số liệu quyết toán."
      );
    }
  };

  const confirmSettlement = async () => {
    if (!selected || !settlement || settlement.status !== "preview") return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<{ settlement: Settlement }>(
        `/admin/departure-settlement/${selected.id}`,
        {
          method: "POST",
          body: JSON.stringify({ notes: settlementNotes })
        }
      );
      setSettlement(result.data?.settlement || null);
      await refresh("Đã xác nhận và lưu snapshot quyết toán chuyến.");
    } catch (confirmError) {
      setError(
        confirmError instanceof Error
          ? confirmError.message
          : "Không xác nhận được quyết toán."
      );
    } finally {
      setBusy(false);
    }
  };

  const exportSettlement = async () => {
    if (!selected || settlement?.status !== "confirmed") return;
    setExporting(true);
    setError("");
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
      const response = await fetch(
        `${base}/admin/departure-settlement/${selected.id}/export`,
        { credentials: "include", cache: "no-store" }
      );
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.message || "Không xuất được file quyết toán.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `quyet-toan-chuyen-${selected.id}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Đã tải Excel quyết toán từ snapshot đã xác nhận.");
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Không xuất được file quyết toán."
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="phone-order-form">
      <section className="panel workflow-panel">
        <h2>Chọn lịch khởi hành</h2>
        <label>
          Lịch điều hành
          <select
            aria-label="Lịch điều hành"
            value={selected?.id || ""}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {rows.map((row) => (
              <option
                key={row.id}
                value={row.id}
              >
                {row.tourName} · {displayDate(row.departureDate)}
              </option>
            ))}
          </select>
        </label>
        {!rows.length && <p>Chưa có lịch khởi hành để điều hành.</p>}
      </section>

      {selected && operation && (
        <>
          <section className="panel workflow-panel">
            <div className="row between">
              <div>
                <h2>{selected.tourName}</h2>
                <p>Ngày khởi hành {displayDate(selected.departureDate)}</p>
                <strong>Trạng thái: {statusLabels[operation.status]}</strong>
              </div>
              {canManageOperations && next && (
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (next === "closed") {
                      void update(
                        `/admin/departure-operations/${selected.id}/status`,
                        "PATCH",
                        {
                          status: next,
                          closeSummary
                        },
                        "Đã chốt chuyến và lưu tổng kết."
                      );
                    } else {
                      void update(
                        `/admin/departure-operations/${selected.id}/status`,
                        "PATCH",
                        {
                          status: next
                        },
                        `Đã chuyển sang ${statusLabels[next]}.`
                      );
                    }
                  }}
                >
                  {next === "closed"
                    ? "Chốt chuyến"
                    : `Chuyển: ${statusLabels[next]}`}
                </button>
              )}
            </div>
            {canManageOperations && next === "closed" && (
              <label>
                Tổng kết chuyến (tối thiểu 10 ký tự)
                <textarea
                  value={closeSummary}
                  maxLength={2000}
                  onChange={(event) => setCloseSummary(event.target.value)}
                />
              </label>
            )}
            {canManageOperations && <h3>Checklist trước khởi hành</h3>}
            {canManageOperations &&
              operation.checklist.map((item) => (
                <label
                  className="row"
                  key={item.key}
                >
                  <input
                    type="checkbox"
                    checked={item.done}
                    disabled={
                      busy ||
                      ["in-progress", "completed", "closed"].includes(
                        operation.status
                      )
                    }
                    onChange={(event) => {
                      void update(
                        `/admin/departure-operations/${selected.id}/checklist`,
                        "PATCH",
                        {
                          key: item.key,
                          done: event.target.checked
                        },
                        "Đã cập nhật checklist."
                      );
                    }}
                  />
                  {item.label}
                </label>
              ))}
          </section>

          {canSettleFinance && operation.status === "closed" && (
            <section className="panel workflow-panel">
              <h2>Quyết toán tài chính chuyến</h2>
              <p>
                Doanh thu chỉ lấy đơn đã thanh toán đủ, trừ hoàn tiền đã hoàn
                tất. Chi phí chỉ gồm khoản gắn trực tiếp với lịch khởi hành.
              </p>
              {!settlement && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void previewSettlement()}
                >
                  Xem số liệu đối soát
                </button>
              )}
              {settlement && (
                <>
                  <div className="metric-grid">
                    {(
                      [
                        ["grossRevenue", "Doanh thu gốc"],
                        ["allocatedDiscount", "Giảm giá"],
                        ["refunded", "Hoàn tiền"],
                        ["revenue", "Doanh thu ròng"],
                        ["plannedExpenses", "Chi phí dự toán"],
                        ["actualExpenses", "Chi phí thực tế"],
                        ["profit", "Chênh lệch sau chi phí"]
                      ] as const
                    ).map(([key, label]) => (
                      <div
                        className="metric-card"
                        key={key}
                      >
                        <span>{label}</span>
                        <strong className="metric-value">
                          {Number(settlement[key] || 0).toLocaleString("vi-VN")}{" "}
                          đ
                        </strong>
                      </div>
                    ))}
                  </div>
                  <p>
                    {settlement.orderCount} đơn · {settlement.expenseCount}{" "}
                    khoản chi ·{" "}
                    {settlement.status === "confirmed"
                      ? "Đã xác nhận snapshot"
                      : "Bản xem trước"}
                  </p>
                  {settlement.status === "preview" && (
                    <>
                      <label>
                        Ghi chú quyết toán
                        <textarea
                          maxLength={2000}
                          value={settlementNotes}
                          onChange={(event) =>
                            setSettlementNotes(event.target.value)
                          }
                        />
                      </label>
                      <button
                        className="btn btn-primary"
                        type="button"
                        disabled={busy}
                        onClick={() => void confirmSettlement()}
                      >
                        Xác nhận quyết toán
                      </button>
                    </>
                  )}
                  {settlement.status === "confirmed" && (
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={() => void exportSettlement()}
                    >
                      {exporting ? "Đang tạo file…" : "Xuất Excel quyết toán"}
                    </button>
                  )}
                </>
              )}
            </section>
          )}

          {canManageOperations && (
            <section className="panel workflow-panel">
              <h2>Ghi nhận sự cố</h2>
              <form
                className="phone-order-grid"
                onSubmit={submitIncident}
              >
                <label>
                  Nội dung sự cố
                  <input
                    required
                    minLength={3}
                    maxLength={160}
                    value={incidentTitle}
                    onChange={(event) => setIncidentTitle(event.target.value)}
                  />
                </label>
                <label>
                  Mức độ
                  <select
                    value={incidentPriority}
                    onChange={(event) =>
                      setIncidentPriority(event.target.value)
                    }
                  >
                    <option value="low">Thấp</option>
                    <option value="normal">Thông thường</option>
                    <option value="high">Cao</option>
                  </select>
                </label>
                <label>
                  Người phụ trách
                  <input
                    maxLength={120}
                    value={incidentAssignee}
                    onChange={(event) =>
                      setIncidentAssignee(event.target.value)
                    }
                  />
                </label>
                <label>
                  Mô tả
                  <textarea
                    maxLength={2000}
                    value={incidentDescription}
                    onChange={(event) =>
                      setIncidentDescription(event.target.value)
                    }
                  />
                </label>
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  type="submit"
                >
                  Lưu sự cố
                </button>
              </form>
              {operation.incidents.map((incident) => (
                <div
                  className="row between"
                  key={incident._id}
                >
                  <span>
                    <strong>{incident.title}</strong> ·{" "}
                    {incident.priority === "high"
                      ? "Ưu tiên cao"
                      : incident.priority === "low"
                        ? "Ưu tiên thấp"
                        : "Thông thường"}
                    {incident.assignedTo ? ` · ${incident.assignedTo}` : ""} ·{" "}
                    {incident.status === "open"
                      ? "Đang mở"
                      : `Đã xử lý: ${incident.resolution}`}
                  </span>
                  {incident.status === "open" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const resolution = window.prompt(
                          "Nhập kết quả xử lý sự cố:"
                        );
                        if (resolution?.trim())
                          void update(
                            `/admin/departure-operations/${selected.id}/incidents/${incident._id}`,
                            "PATCH",
                            { resolution },
                            "Đã đóng sự cố."
                          );
                      }}
                    >
                      Đóng sự cố
                    </button>
                  )}
                </div>
              ))}
            </section>
          )}

          {canManageOperations && (
            <section className="panel workflow-panel">
              <h2>Thay đổi lịch trình</h2>
              <form
                className="phone-order-grid"
                onSubmit={(event) => {
                  event.preventDefault();
                  void update(
                    `/admin/departure-operations/${selected.id}/itinerary-changes`,
                    "POST",
                    {
                      summary: changeSummary,
                      reason: changeReason
                    },
                    "Đã ghi thay đổi và tạo thông báo trong tài khoản khách có đơn ở lịch này."
                  );
                  setChangeSummary("");
                  setChangeReason("");
                }}
              >
                <label>
                  Nội dung cập nhật
                  <input
                    required
                    minLength={5}
                    maxLength={240}
                    value={changeSummary}
                    onChange={(event) => setChangeSummary(event.target.value)}
                  />
                </label>
                <label>
                  Lý do
                  <input
                    maxLength={1000}
                    value={changeReason}
                    onChange={(event) => setChangeReason(event.target.value)}
                  />
                </label>
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  type="submit"
                >
                  Lưu và thông báo khách
                </button>
              </form>
              {operation.itineraryChanges.map((change) => (
                <p key={change._id}>
                  {change.summary}
                  {change.reason ? ` · ${change.reason}` : ""}
                </p>
              ))}
            </section>
          )}
        </>
      )}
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
    </div>
  );
}
