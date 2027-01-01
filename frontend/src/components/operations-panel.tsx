"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { AdminComplaints } from "./complaint-center";
import CustomerHistory from "./customer-history";
import ContractManager from "./contract-manager";
import CustomerFollowups from "./customer-followups";
import RoomingManager from "./rooming-manager";

type Customer = {
  phone: string;
  name: string;
  preferences: string;
  notes: string;
  followUpAt?: string;
  followUpStatus: string;
  pipelineStage: string;
  source: string;
  estimatedValue: number;
  lastContactAt?: string | null;
  pipelineHistory?: { stage: string; actor: string; at: string | null }[];
  version: number;
  isDemo?: boolean;
};
type Order = {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  total: number;
  status: string;
  paymentStatus: string;
  items: {
    name: string;
    tourId?: string;
    departureId?: string;
    departureDate?: string;
    quantityAdult: number;
    quantityChildren: number;
    quantityBaby: number;
  }[];
};
type Passenger = {
  personId?: string;
  name: string;
  type: string;
  pickup: string;
  tourId?: string;
  departureId?: string;
};
type ManifestAssignment = {
  key: string;
  tourId: string;
  departureId: string;
  tourName: string;
  departureDate?: string | null;
  adult: number;
  children: number;
  baby: number;
};
type Refund = {
  id: string;
  orderId: string;
  amount: number;
  reason: string;
  status: string;
  reference?: string;
};
type Stop = { name: string; lat: number; lng: number };
type Data = {
  customers: Customer[];
  orders: Order[];
  refunds: Refund[];
  audits: {
    id: string;
    action: string;
    actor: string;
    entityId: string;
    createdAt: string;
  }[];
  jobs: { id: string; subject: string; status: string; attempts: number }[];
  tours: { id: string; name: string; stops: Stop[] }[];
  customerPipeline?: {
    counts: Record<string, number>;
    dueFollowUps: number;
  };
};
type AuditRow = {
  id: string;
  action: string;
  actorName: string;
  actorType: string;
  entityType: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  changedFields: string[];
  createdAt: string;
};
type AuditResult = {
  audits: AuditRow[];
  total: number;
  page: number;
  pageCount: number;
};
type Metrics = {
  tours: { _id: string; name: string; seats: number }[];
  staff: { _id: string; orders: number; revenue: number }[];
  monthly: { _id: string; revenue: number; orders: number }[];
  chat: { answered: number; averageSeconds: number | null };
};
const cash = (n: number) => n.toLocaleString("vi-VN") + " ₫";
const manifestAssignmentKey = (tourId?: string, departureId?: string) =>
  JSON.stringify([tourId || "", departureId || ""]);
const dateLabel = (value?: string | null) => {
  if (!value) return "Chưa có ngày";
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "Chưa có ngày"
    : date.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
};
const assignmentLabel = (assignment: ManifestAssignment) =>
  `${assignment.tourName || "Tour"} · ${dateLabel(assignment.departureDate)}`;
const pipelineLabels: Record<string, string> = {
  lead: "Tiềm năng",
  contacted: "Đã liên hệ",
  qualified: "Đủ điều kiện",
  proposal: "Đã tư vấn",
  won: "Đã đặt tour",
  lost: "Không tiếp tục"
};
const sourceLabels: Record<string, string> = {
  website: "Website",
  phone: "Tổng đài",
  referral: "Giới thiệu",
  social: "Mạng xã hội",
  other: "Khác"
};
const csv = (rows: (string | number)[][], filename: string) => {
  const content =
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map((value) => {
            let text = String(value);
            if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
            return '"' + text.replace(/"/g, '""') + '"';
          })
          .join(",")
      )
      .join("\r\n");
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const blankCustomer = (): Customer => ({
  phone: "",
  name: "",
  preferences: "",
  notes: "",
  followUpStatus: "none",
  pipelineStage: "lead",
  source: "other",
  estimatedValue: 0,
  version: 0
});

export default function OperationsPanel({ initial }: { initial: Data }) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState("customers");
  const [customer, setCustomer] = useState<Customer>(blankCustomer);
  const [orderId, setOrderId] = useState("");
  const [passengers, setPassengers] = useState<Passenger[]>([]);
  const [assignments, setAssignments] = useState<ManifestAssignment[]>([]);
  const [refundAmount, setRefundAmount] = useState(0);
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [tourId, setTourId] = useState("");
  const [stops, setStops] = useState<Stop[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [auditHistory, setAuditHistory] = useState<AuditResult | null>(null);
  const [auditEntityType, setAuditEntityType] = useState("");
  const [auditKeyword, setAuditKeyword] = useState("");
  const [auditAppliedEntityType, setAuditAppliedEntityType] = useState("");
  const [auditAppliedKeyword, setAuditAppliedKeyword] = useState("");
  useEffect(() => {
    const requestedTab = new URLSearchParams(window.location.search).get("tab");
    if (
      [
        "customers",
        "complaints",
        "contracts",
        "manifest",
        "rooming",
        "refunds",
        "metrics",
        "audit",
        "mail",
        "map"
      ].includes(requestedTab || "")
    ) {
      setTab(requestedTab || "customers");
    }
  }, []);
  const order = data.orders.find((item) => item.id === orderId);
  const refresh = async () => {
    const result = await api<Data>("/admin/operations/list");
    if (result.data) setData(result.data);
  };
  const run = async (path: string, method: string, body: unknown) => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await api<{
        customer?: Customer;
        passengers?: Passenger[];
        assignments?: ManifestAssignment[];
      }>(
        "/admin/operations/" + path,
        {
          method,
          body: JSON.stringify(body)
        }
      );
      if (path === "customer" && result.data?.customer) {
        setCustomer(result.data.customer);
      }
      if (path.startsWith("manifest/") && result.data?.passengers) {
        setPassengers(result.data.passengers);
        setAssignments(result.data.assignments || []);
      }
      await refresh();
      setNotice("Đã lưu thay đổi.");
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không thể lưu.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const loadAudit = useCallback(
    async (page = 1) => {
      const query = new URLSearchParams({
        page: String(page),
        limit: "25",
        entityType: auditAppliedEntityType,
        keyword: auditAppliedKeyword
      });
      try {
        const result = await api<AuditResult>(
          "/admin/operations/audit?" + query.toString()
        );
        if (result.data) setAuditHistory(result.data);
      } catch (error) {
        setError(
          error instanceof Error ? error.message : "Không tải được nhật ký."
        );
      }
    },
    [auditAppliedEntityType, auditAppliedKeyword]
  );
  useEffect(() => {
    if (tab === "metrics") {
      api<Metrics>("/admin/operations/metrics")
        .then((result) => setMetrics(result.data || null))
        .catch((error) => setError(error.message));
    }
  }, [tab]);
  useEffect(() => {
    if (tab === "audit") void loadAudit();
  }, [tab, loadAudit]);
  const selectOrder = async (id: string) => {
    setOrderId(id);
    setPassengers([]);
    setAssignments([]);
    if (!id || tab !== "manifest") return;
    try {
      const result = await api<{
        passengers: Passenger[];
        assignments: ManifestAssignment[];
      }>("/admin/operations/manifest/" + id);
      setPassengers(result.data?.passengers || []);
      setAssignments(result.data?.assignments || []);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không tải được đoàn khách."
      );
    }
  };
  const selectTour = (id: string) => {
    setTourId(id);
    setStops(data.tours.find((item) => item.id === id)?.stops || []);
  };
  const submit = (event: FormEvent, action: () => void) => {
    event.preventDefault();
    action();
  };
  const orderSelect = (
    <label>
      Đơn hàng
      <select
        value={orderId}
        onChange={(event) => void selectOrder(event.target.value)}
      >
        <option value="">Chọn đơn</option>
        {data.orders.map((item) => (
          <option
            key={item.id}
            value={item.id}
          >
            {item.code} · {item.fullName} · {item.status}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="ops-panel">
      <nav
        className="ops-tabs"
        aria-label="Vận hành"
      >
        {[
          ["customers", "CRM khách hàng"],
          ["complaints", "Khiếu nại"],
          ["contracts", "Hợp đồng"],
          ["manifest", "Đoàn khách"],
          ["rooming", "Chia phòng"],
          ["refunds", "Hoàn tiền"],
          ["metrics", "Báo cáo"],
          ["audit", "Nhật ký"],
          ["mail", "Thông báo"],
          ["map", "Bản đồ"]
        ].map(([key, label]) => (
          <button
            type="button"
            key={key}
            className={tab === key ? "active" : ""}
            onClick={() => {
              setTab(key);
              setError("");
              setNotice("");
              setOrderId("");
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      {error && (
        <p
          role="alert"
          className="error"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="success"
        >
          {notice}
        </p>
      )}
      {tab === "complaints" && <AdminComplaints />}
      {tab === "contracts" && <ContractManager orders={data.orders} />}
      {tab === "rooming" && <RoomingManager />}
      {tab === "customers" && (
        <section className="panel workflow-panel">
          <CustomerFollowups />
          <h2>CRM và quy trình chăm sóc khách</h2>
          <p>
            Phân loại cơ hội, theo dõi giá trị dự kiến và lịch liên hệ tiếp
            theo.
          </p>
          <div className="customer-pipeline-metrics">
            {Object.entries(pipelineLabels).map(([key, label]) => (
              <div key={key}>
                <strong>{data.customerPipeline?.counts?.[key] || 0}</strong>
                <span>{label}</span>
              </div>
            ))}
            <div className="is-due">
              <strong>{data.customerPipeline?.dueFollowUps || 0}</strong>
              <span>Lịch gọi đã đến hạn</span>
            </div>
          </div>
          {customer.phone && (
            <CustomerHistory
              key={customer.phone}
              phone={customer.phone}
            />
          )}
          <select
            aria-label="Chọn khách"
            value={customer.phone}
            onChange={(event) => {
              const found = data.customers.find(
                (item) => item.phone === event.target.value
              );
              setCustomer(found || blankCustomer());
            }}
          >
            <option value="">Hồ sơ mới</option>
            {data.customers.map((item) => (
              <option
                key={item.phone}
                value={item.phone}
              >
                {item.name} · {item.phone} ·{" "}
                {pipelineLabels[item.pipelineStage || "lead"] || "Tiềm năng"}
                {item.isDemo ? " · Dữ liệu mẫu" : ""}
              </option>
            ))}
          </select>
          <form
            className="phone-order-grid"
            onSubmit={(event) =>
              submit(
                event,
                () =>
                  void run("customer", "PUT", {
                    phone: customer.phone,
                    name: customer.name,
                    preferences: customer.preferences,
                    notes: customer.notes,
                    followUpStatus: customer.followUpStatus,
                    followUpAt: customer.followUpAt || null,
                    pipelineStage: customer.pipelineStage,
                    source: customer.source,
                    estimatedValue: customer.estimatedValue,
                    version: customer.version
                  })
              )
            }
          >
            <label>
              Điện thoại
              <input
                required
                pattern="0[0-9]{9}"
                value={customer.phone}
                onChange={(e) =>
                  setCustomer({ ...customer, phone: e.target.value })
                }
              />
            </label>
            <label>
              Tên
              <input
                value={customer.name}
                onChange={(e) =>
                  setCustomer({ ...customer, name: e.target.value })
                }
              />
            </label>
            <label>
              Giai đoạn chăm sóc
              <select
                value={customer.pipelineStage || "lead"}
                onChange={(e) =>
                  setCustomer({ ...customer, pipelineStage: e.target.value })
                }
              >
                {Object.entries(pipelineLabels).map(([value, label]) => (
                  <option
                    key={value}
                    value={value}
                  >
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Nguồn khách
              <select
                value={customer.source || "other"}
                onChange={(e) =>
                  setCustomer({ ...customer, source: e.target.value })
                }
              >
                {Object.entries(sourceLabels).map(([value, label]) => (
                  <option
                    key={value}
                    value={value}
                  >
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Giá trị cơ hội dự kiến
              <input
                type="number"
                min="0"
                max="1000000000000"
                step="1000"
                value={customer.estimatedValue || 0}
                onChange={(e) =>
                  setCustomer({
                    ...customer,
                    estimatedValue: Number(e.target.value)
                  })
                }
              />
            </label>
            <label>
              Sở thích
              <input
                value={customer.preferences}
                onChange={(e) =>
                  setCustomer({ ...customer, preferences: e.target.value })
                }
              />
            </label>
            <label>
              Ghi chú
              <textarea
                value={customer.notes}
                onChange={(e) =>
                  setCustomer({ ...customer, notes: e.target.value })
                }
              />
            </label>
            <label>
              Hẹn gọi lại
              <input
                type="date"
                value={customer.followUpAt?.slice(0, 10) || ""}
                onChange={(e) =>
                  setCustomer({ ...customer, followUpAt: e.target.value })
                }
              />
            </label>
            <label>
              Trạng thái
              <select
                value={customer.followUpStatus}
                onChange={(e) =>
                  setCustomer({ ...customer, followUpStatus: e.target.value })
                }
              >
                <option value="none">Không hẹn</option>
                <option value="pending">Chờ gọi</option>
                <option value="done">Đã gọi</option>
              </select>
            </label>
            <button disabled={busy}>Lưu hồ sơ</button>
          </form>
          {!!customer.phone && (
            <p>
              Giai đoạn:{" "}
              {pipelineLabels[customer.pipelineStage || "lead"] || "Tiềm năng"}{" "}
              · Nguồn: {sourceLabels[customer.source || "other"] || "Khác"} ·
              Giá trị dự kiến: {cash(customer.estimatedValue || 0)}
              {customer.lastContactAt
                ? " · Liên hệ gần nhất: " +
                  new Date(customer.lastContactAt).toLocaleDateString("vi-VN")
                : ""}
              <br />
              {
                data.orders.filter((item) => item.phone === customer.phone)
                  .length
              }{" "}
              đơn trong danh sách gần đây ·{" "}
              {cash(
                data.orders
                  .filter(
                    (item) =>
                      item.phone === customer.phone &&
                      item.paymentStatus === "paid" &&
                      item.status !== "cancel"
                  )
                  .reduce((a, b) => a + b.total, 0)
              )}{" "}
              đã thanh toán
            </p>
          )}
          {customer.pipelineHistory?.length ? (
            <details className="customer-pipeline-history">
              <summary>
                Lịch sử giai đoạn ({customer.pipelineHistory.length})
              </summary>
              <ol>
                {customer.pipelineHistory
                  .slice()
                  .reverse()
                  .map((event, index) => (
                    <li key={customer.phone + "-stage-" + index}>
                      <strong>
                        {pipelineLabels[event.stage] || event.stage}
                      </strong>
                      <span>
                        {event.at
                          ? new Date(event.at).toLocaleString("vi-VN", {
                              timeZone: "Asia/Ho_Chi_Minh"
                            })
                          : ""}
                      </span>
                    </li>
                  ))}
              </ol>
            </details>
          ) : null}
        </section>
      )}
      {tab === "manifest" && (
        <section className="panel workflow-panel">
          <h2>Danh sách đoàn</h2>
          {orderSelect}
          {order && (
            <>
              <p>{order.items.map((item) => item.name).join(" · ")}</p>
              <div aria-label="Số khách theo tour và lịch khởi hành">
                {assignments.map((assignment) => {
                  const assigned = passengers.filter(
                    (person) =>
                      manifestAssignmentKey(
                        person.tourId,
                        person.departureId
                      ) === assignment.key
                  );
                  const counts = {
                    adult: assigned.filter((person) => person.type === "adult")
                      .length,
                    children: assigned.filter(
                      (person) => person.type === "children"
                    ).length,
                    baby: assigned.filter((person) => person.type === "baby")
                      .length
                  };
                  return (
                    <p key={assignment.key}>
                      <strong>{assignmentLabel(assignment)}</strong>:{" "}
                      {assigned.length}/
                      {assignment.adult + assignment.children + assignment.baby}{" "}
                      khách ({counts.adult}/{assignment.adult} người lớn,{" "}
                      {counts.children}/{assignment.children} trẻ em,{" "}
                      {counts.baby}/{assignment.baby} em bé)
                    </p>
                  );
                })}
              </div>
              {passengers.map((person, index) => (
                <div
                  className="phone-order-grid"
                  key={index}
                >
                  <label>
                    Họ tên
                    <input
                      value={person.name}
                      onChange={(e) =>
                        setPassengers((prev) =>
                          prev.map((p, i) =>
                            i === index ? { ...p, name: e.target.value } : p
                          )
                        )
                      }
                    />
                  </label>
                  <label>
                    Loại
                    <select
                      value={person.type}
                      onChange={(e) =>
                        setPassengers((prev) =>
                          prev.map((p, i) =>
                            i === index ? { ...p, type: e.target.value } : p
                          )
                        )
                      }
                    >
                      <option value="adult">Người lớn</option>
                      <option value="children">Trẻ em</option>
                      <option value="baby">Em bé</option>
                    </select>
                  </label>
                  {assignments.length > 1 ? (
                    <label>
                      Tour và lịch khởi hành
                      <select
                        value={
                          assignments.some(
                            (assignment) =>
                              assignment.key ===
                              manifestAssignmentKey(
                                person.tourId,
                                person.departureId
                              )
                          )
                            ? manifestAssignmentKey(
                                person.tourId,
                                person.departureId
                              )
                            : ""
                        }
                        onChange={(event) => {
                          const assignment = assignments.find(
                            (item) => item.key === event.target.value
                          );
                          if (!assignment) return;
                          setPassengers((prev) =>
                            prev.map((p, i) =>
                              i === index
                                ? {
                                    ...p,
                                    tourId: assignment.tourId,
                                    departureId: assignment.departureId
                                  }
                                : p
                            )
                          );
                        }}
                      >
                        <option value="">Chọn tour và lịch</option>
                        {assignments.map((assignment) => (
                          <option
                            key={assignment.key}
                            value={assignment.key}
                          >
                            {assignmentLabel(assignment)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : assignments[0] ? (
                    <p>
                      Tour và lịch khởi hành: {assignmentLabel(assignments[0])}
                    </p>
                  ) : null}
                  <label>
                    Điểm đón
                    <input
                      value={person.pickup}
                      onChange={(e) =>
                        setPassengers((prev) =>
                          prev.map((p, i) =>
                            i === index ? { ...p, pickup: e.target.value } : p
                          )
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setPassengers((prev) =>
                        prev.filter((_, i) => i !== index)
                      )
                    }
                  >
                    Xóa
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setPassengers((prev) => [
                    ...prev,
                    {
                      name: "",
                      type: "adult",
                      pickup: "",
                      tourId:
                        assignments.length === 1 ? assignments[0].tourId : "",
                      departureId:
                        assignments.length === 1
                          ? assignments[0].departureId
                          : ""
                    }
                  ])
                }
              >
                Thêm hành khách
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run("manifest/" + orderId, "PUT", { passengers })
                }
              >
                Lưu đoàn
              </button>
              <button
                type="button"
                onClick={() =>
                  csv(
                    [
                      ["Họ tên", "Loại", "Tour", "Ngày đi", "Điểm đón"],
                      ...passengers.map((person) => {
                        const assignment = assignments.find(
                          (item) =>
                            item.key ===
                            manifestAssignmentKey(
                              person.tourId,
                              person.departureId
                            )
                        );
                        return [
                          person.name,
                          person.type,
                          assignment?.tourName || "",
                          assignment ? dateLabel(assignment.departureDate) : "",
                          person.pickup
                        ];
                      })
                    ],
                    order.code
                  )
                }
              >
                Xuất CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
              >
                In / PDF
              </button>
              <div className="ops-print">
                <h2>Đoàn {order.code}</h2>
                {passengers.map((p, i) => (
                  <p key={i}>
                    {p.name} · {p.type} ·{" "}
                    {assignments.find(
                      (item) =>
                        item.key ===
                        manifestAssignmentKey(p.tourId, p.departureId)
                    )?.tourName || "Chưa phân lịch"}{" "}
                    ·{" "}
                    {dateLabel(
                      assignments.find(
                        (item) =>
                          item.key ===
                          manifestAssignmentKey(p.tourId, p.departureId)
                      )?.departureDate
                    )}{" "}
                    · {p.pickup}
                  </p>
                ))}
              </div>
            </>
          )}
          <button
            type="button"
            onClick={() =>
              csv(
                [
                  ["Mã đơn", "Khách", "Tour", "Ngày đi", "Số khách"],
                  ...data.orders
                    .filter((o) => o.status !== "cancel")
                    .flatMap((o) =>
                      o.items.map((i) => [
                        o.code,
                        o.fullName,
                        i.name,
                        i.departureDate || "",
                        i.quantityAdult + i.quantityChildren + i.quantityBaby
                      ])
                    )
                ],
                "doan-khach"
              )
            }
          >
            Xuất danh sách đơn
          </button>
        </section>
      )}
      {tab === "refunds" && (
        <section className="panel workflow-panel">
          <h2>Hồ sơ hoàn tiền</h2>
          <p>
            Thực hiện hoàn tại ngân hàng hoặc cổng thanh toán, sau đó nhập mã
            đối soát để hoàn tất hồ sơ.
          </p>
          <form
            className="phone-order-grid"
            onSubmit={(event) =>
              submit(
                event,
                () =>
                  void run("refund", "POST", {
                    orderId,
                    amount: refundAmount,
                    reason
                  })
              )
            }
          >
            {orderSelect}
            <label>
              Số tiền
              <input
                type="number"
                min={1}
                required
                value={refundAmount}
                onChange={(e) => setRefundAmount(Number(e.target.value))}
              />
            </label>
            <label>
              Lý do
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button disabled={busy || !orderId}>Lập yêu cầu</button>
          </form>
          <label>
            Mã đối soát
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
          {data.refunds.map((r) => (
            <div
              className="row"
              key={r.id}
            >
              <span>
                {r.orderId} · {cash(r.amount)} · {r.status} · {r.reason}
              </span>
              {r.status === "requested" && (
                <>
                  <button
                    onClick={() =>
                      void run("refund/" + r.id, "PATCH", {
                        status: "approved"
                      })
                    }
                  >
                    Duyệt
                  </button>
                  <button
                    onClick={() =>
                      void run("refund/" + r.id, "PATCH", {
                        status: "rejected"
                      })
                    }
                  >
                    Từ chối
                  </button>
                </>
              )}
              {r.status === "approved" && (
                <button
                  disabled={!reference.trim()}
                  onClick={() =>
                    void run("refund/" + r.id, "PATCH", {
                      status: "completed",
                      reference
                    })
                  }
                >
                  Xác nhận đã hoàn
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      {tab === "metrics" && (
        <section className="panel workflow-panel">
          <h2>Hiệu quả kinh doanh</h2>
          {metrics && (
            <>
              <p>
                Chat đã trả lời · {metrics.chat.answered} · Phản hồi đầu tiên
                trung bình ·{" "}
                {metrics.chat.averageSeconds === null
                  ? "—"
                  : Math.round(metrics.chat.averageSeconds) + " giây"}
              </p>
              <h3>Doanh thu theo tháng</h3>
              {metrics.monthly.map((m) => (
                <p key={m._id}>
                  {m._id} · {cash(m.revenue)} · {m.orders} đơn
                </p>
              ))}
              <h3>Tour bán nhiều</h3>
              {metrics.tours.map((t) => (
                <p key={t._id}>
                  {t.name} · {t.seats} khách
                </p>
              ))}
              <h3>Nhân viên tổng đài</h3>
              {metrics.staff.map((s) => (
                <p key={s._id}>
                  {s._id} · {s.orders} đơn · {cash(s.revenue)}
                </p>
              ))}
              <button
                onClick={() =>
                  csv(
                    [
                      ["Tháng", "Doanh thu", "Đơn"],
                      ...metrics.monthly.map((m) => [
                        m._id,
                        m.revenue,
                        m.orders
                      ])
                    ],
                    "doanh-thu"
                  )
                }
              >
                Xuất báo cáo
              </button>
            </>
          )}
        </section>
      )}
      {tab === "audit" && (
        <section className="panel workflow-panel">
          <h2>Nhật ký thao tác</h2>
          <form
            className="audit-filters"
            onSubmit={(event) => {
              event.preventDefault();
              setAuditAppliedEntityType(auditEntityType);
              setAuditAppliedKeyword(auditKeyword);
              if (
                auditEntityType === auditAppliedEntityType &&
                auditKeyword === auditAppliedKeyword
              ) {
                void loadAudit(1);
              }
            }}
          >
            <label>
              Loại đối tượng
              <input
                value={auditEntityType}
                onChange={(event) => setAuditEntityType(event.target.value)}
                placeholder="tour, article, refund..."
                maxLength={80}
              />
            </label>
            <label>
              Từ khóa
              <input
                value={auditKeyword}
                onChange={(event) => setAuditKeyword(event.target.value)}
                placeholder="Hành động hoặc mã đối tượng"
                maxLength={120}
              />
            </label>
            <button type="submit">Lọc nhật ký</button>
          </form>
          {!auditHistory?.audits.length && <p>Chưa có nhật ký phù hợp.</p>}
          {auditHistory?.audits.map((audit) => (
            <article
              className="audit-entry"
              key={audit.id}
            >
              <p>
                <time dateTime={audit.createdAt}>
                  {new Date(audit.createdAt).toLocaleString("vi-VN")}
                </time>
                {" · "}
                <strong>{audit.action}</strong>
                {" · "}
                {audit.actorName}
                {" · "}
                {audit.entityType} / {audit.entityId}
              </p>
              {audit.changedFields.length > 0 ? (
                <details>
                  <summary>Thay đổi: {audit.changedFields.join(", ")}</summary>
                  <div className="audit-values">
                    <div>
                      <h3>Trước</h3>
                      <pre>{JSON.stringify(audit.before, null, 2)}</pre>
                    </div>
                    <div>
                      <h3>Sau</h3>
                      <pre>{JSON.stringify(audit.after, null, 2)}</pre>
                    </div>
                  </div>
                </details>
              ) : (
                <p className="muted">
                  Bản ghi cũ hoặc thao tác không có snapshot.
                </p>
              )}
            </article>
          ))}
          {auditHistory && auditHistory.pageCount > 1 && (
            <footer className="audit-pagination">
              <button
                type="button"
                disabled={auditHistory.page <= 1}
                onClick={() => void loadAudit(auditHistory.page - 1)}
              >
                Trang trước
              </button>
              <span>
                Trang {auditHistory.page} / {auditHistory.pageCount} · Tổng{" "}
                {auditHistory.total}
              </span>
              <button
                type="button"
                disabled={auditHistory.page >= auditHistory.pageCount}
                onClick={() => void loadAudit(auditHistory.page + 1)}
              >
                Trang sau
              </button>
            </footer>
          )}
        </section>
      )}
      {tab === "mail" && (
        <section className="panel workflow-panel">
          <h2>Hàng đợi email</h2>
          <p>Kiểm tra cấu hình SMTP nếu thư còn chờ.</p>
          {data.jobs.map((j) => (
            <p key={j.id}>
              {j.subject} · {j.status} · {j.attempts} lần
            </p>
          ))}
        </section>
      )}
      {tab === "map" && (
        <section className="panel workflow-panel">
          <h2>Điểm tham quan trên bản đồ</h2>
          <select
            value={tourId}
            onChange={(e) => selectTour(e.target.value)}
          >
            <option value="">Chọn tour</option>
            {data.tours.map((t) => (
              <option
                key={t.id}
                value={t.id}
              >
                {t.name}
              </option>
            ))}
          </select>
          {tourId && (
            <>
              {stops.map((stop, index) => (
                <div
                  className="phone-order-grid"
                  key={index}
                >
                  {(["name", "lat", "lng"] as const).map((field) => (
                    <label key={field}>
                      {field}
                      <input
                        type={field === "name" ? "text" : "number"}
                        step="any"
                        value={stop[field]}
                        onChange={(e) =>
                          setStops((prev) =>
                            prev.map((s, i) =>
                              i === index
                                ? {
                                    ...s,
                                    [field]:
                                      field === "name"
                                        ? e.target.value
                                        : Number(e.target.value)
                                  }
                                : s
                            )
                          )
                        }
                      />
                    </label>
                  ))}
                  <button
                    onClick={() =>
                      setStops((prev) => prev.filter((_, i) => i !== index))
                    }
                  >
                    Xóa
                  </button>
                </div>
              ))}
              <button
                onClick={() =>
                  setStops((prev) => [...prev, { name: "", lat: 0, lng: 0 }])
                }
              >
                Thêm điểm
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  void run("tour-stops/" + tourId, "PUT", { stops })
                }
              >
                Lưu bản đồ
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
