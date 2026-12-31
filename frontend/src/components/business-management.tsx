"use client";
import Receivables from "./receivables";
import OperationCalendar from "./operation-calendar";
import PartnerPayables from "./partner-payables";
import SupplierManagement from "./supplier-management";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { money } from "./tours";

type Partner = {
  accountId: string;
  id: string;
  type: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  status: string;
};
type Assignment = {
  id: string;
  tourId: string;
  departureId: string;
  partnerId: string;
  service: string;
  serviceDate: string;
  status: string;
  notes: string;
};
type Expense = {
  id: string;
  tourId: string;
  departureId: string;
  partnerId: string;
  title: string;
  planned: number;
  actual: number;
  incurredAt: string;
  notes: string;
};
type Data = {
  partners: Partner[];
  services: {
    id: string;
    partnerId: string;
    code: string;
    name: string;
    category: string;
    unit: string;
    unitPrice: number;
    capacity: number;
    validFrom: string;
    validUntil: string;
    cancellationPolicy: string;
    notes: string;
    status: string;
  }[];
  contracts: {
    id: string;
    partnerId: string;
    contractNo: string;
    title: string;
    signedAt: string | null;
    validFrom: string;
    validUntil: string;
    paymentTerms: string;
    cancellationTerms: string;
    notes: string;
    status: string;
  }[];
  assignments: Assignment[];
  expenses: Expense[];
  tours: { id: string; name: string }[];
  departures: { id: string; tourId: string; departureDate: string }[];
};
type Report = {
  totals: { revenue: number; planned: number; actual: number; profit: number };
  tours: {
    tourId: string;
    name: string;
    revenue: number;
    planned: number;
    actual: number;
    profit: number;
  }[];
  months: {
    _id: string;
    revenue: number;
    orders: number;
    actual: number;
    planned: number;
    profit: number;
  }[];
};

const today = () => new Date().toISOString().slice(0, 10);
const emptyPartner = (): Omit<Partner, "id"> => ({
  accountId: "",
  type: "supplier",
  name: "",
  contactName: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
  status: "active"
});
const emptyAssignment = (): Omit<Assignment, "id"> => ({
  tourId: "",
  departureId: "",
  partnerId: "",
  service: "",
  serviceDate: today(),
  status: "pending",
  notes: ""
});
const emptyExpense = (): Omit<Expense, "id"> => ({
  tourId: "",
  departureId: "",
  partnerId: "",
  title: "",
  planned: 0,
  actual: 0,
  incurredAt: today(),
  notes: ""
});
const partnerTypes: Record<string, string> = {
  supplier: "Nhà cung cấp",
  hotel: "Khách sạn",
  vehicle: "Xe",
  guide: "Hướng dẫn viên"
};
const partnerFields = (row: Partner): Omit<Partner, "id"> => ({
  accountId: row.accountId || "",
  type: row.type,
  name: row.name,
  contactName: row.contactName,
  phone: row.phone,
  email: row.email,
  address: row.address,
  notes: row.notes,
  status: row.status
});
const assignmentFields = (row: Assignment): Omit<Assignment, "id"> => ({
  tourId: row.tourId,
  departureId: row.departureId,
  partnerId: row.partnerId,
  service: row.service,
  serviceDate: row.serviceDate.slice(0, 10),
  status: row.status,
  notes: row.notes
});
const expenseFields = (row: Expense): Omit<Expense, "id"> => ({
  tourId: row.tourId,
  departureId: row.departureId,
  partnerId: row.partnerId,
  title: row.title,
  planned: row.planned,
  actual: row.actual,
  incurredAt: row.incurredAt.slice(0, 10),
  notes: row.notes
});

export default function BusinessManagement({ initial }: { initial: Data }) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState("partners");
  const [editing, setEditing] = useState("");
  const [partner, setPartner] = useState(emptyPartner);
  const [assignment, setAssignment] = useState(emptyAssignment);
  const [expense, setExpense] = useState(emptyExpense);
  const [report, setReport] = useState<Report | null>(null);
  const [from, setFrom] = useState(today().slice(0, 4) + "-01-01");
  const [to, setTo] = useState(
    String(Number(today().slice(0, 4)) + 1) + "-01-01"
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);

  const refresh = async () => {
    const result = await api<Data>("/admin/business/list");
    if (result.data) {
      setData(result.data);
    }
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không thể xử lý.");
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setEditing("");
    setPartner(emptyPartner());
    setAssignment(emptyAssignment());
    setExpense(emptyExpense());
  };

  const save = (event: FormEvent, resource: string, body: unknown) => {
    event.preventDefault();
    void run(async () => {
      await api(
        "/admin/business/" + resource + (editing ? "/" + editing : ""),
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(body)
        }
      );
      await refresh();
      reset();
      setNotice("Đã lưu dữ liệu.");
    });
  };

  const remove = (resource: string, id: string) => {
    if (!window.confirm("Bạn muốn xóa bản ghi này?")) {
      return;
    }
    void run(async () => {
      await api("/admin/business/" + resource + "/" + id, { method: "DELETE" });
      await refresh();
      reset();
      setNotice("Đã xóa bản ghi.");
    });
  };

  const loadReport = () =>
    run(async () => {
      const result = await api<Report>(
        "/admin/business/report?from=" + from + "&to=" + to
      );
      setReport(result.data || null);
    });

  useEffect(() => {
    if (tab === "report") {
      void loadReport();
    }
    // Tải lại khi chuyển sang báo cáo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const tourName = (id: string) =>
    data.tours.find((tour) => tour.id === id)?.name || id;
  const partnerName = (id: string) =>
    data.partners.find((item) => item.id === id)?.name || "Chưa chọn";
  const changeTab = (name: string) => {
    reset();
    setError("");
    setNotice("");
    setTab(name);
  };

  const tourFields = (
    value: { tourId: string; departureId: string; partnerId: string },
    update: (
      fields: Partial<{
        tourId: string;
        departureId: string;
        partnerId: string;
      }>
    ) => void
  ) => (
    <>
      <label>
        Tour
        <select
          aria-label="Tour"
          required
          value={value.tourId}
          onChange={(event) =>
            update({ tourId: event.target.value, departureId: "" })
          }
        >
          <option value="">Chọn tour</option>
          {data.tours.map((tour) => (
            <option
              key={tour.id}
              value={tour.id}
            >
              {tour.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Lịch khởi hành
        <select
          value={value.departureId}
          onChange={(event) => update({ departureId: event.target.value })}
        >
          <option value="">Chung cho tour</option>
          {data.departures
            .filter((item) => item.tourId === value.tourId)
            .map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.departureDate.slice(0, 10)}
              </option>
            ))}
        </select>
      </label>
      <label>
        Đối tác
        <select
          required={tab === "assignments"}
          value={value.partnerId}
          onChange={(event) => update({ partnerId: event.target.value })}
        >
          <option value="">Chọn đối tác</option>
          {data.partners.map((item) => (
            <option
              key={item.id}
              value={item.id}
            >
              {item.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );

  const actions = (resource: string, id: string, edit: () => void) => (
    <div className="business-actions">
      <button
        type="button"
        onClick={() => {
          setEditing(id);
          edit();
        }}
      >
        Sửa
      </button>
      <button
        type="button"
        onClick={() => remove(resource, id)}
      >
        Xóa
      </button>
    </div>
  );

  const exportReport = async () => {
    if (!report) {
      return;
    }
    setExportingReport(true);
    setError("");
    setNotice("");
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
      const params = new URLSearchParams({ from, to });
      const response = await fetch(
        base + "/admin/business/report/export?" + params.toString(),
        { credentials: "include", cache: "no-store" }
      );
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.message || "Không xuất được báo cáo Excel.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download =
        "bao-cao-doanh-thu-chi-phi-" + from + "-den-" + to + ".xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Đã tải báo cáo Excel theo kỳ đã chọn.");
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Không xuất được báo cáo Excel."
      );
    } finally {
      setExportingReport(false);
    }
  };

  return (
    <div className="business-page">
      <nav
        className="ops-tabs"
        aria-label="Quản lý kinh doanh"
      >
        {[
          ["partners", "Đối tác"],
          ["supplier-management", "Dịch vụ và hợp đồng NCC"],
          ["assignments", "Phân công dịch vụ"],
          ["calendar", "Lịch điều hành"],
          ["expenses", "Chi phí tour"],
          ["receivables", "Công nợ khách hàng"],
          ["payables", "Công nợ đối tác"],
          ["report", "Báo cáo lợi nhuận"]
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={tab === key ? "active" : ""}
            onClick={() => changeTab(key)}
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
      {notice && <p role="status">{notice}</p>}
      {tab === "partners" && (
        <section className="panel workflow-panel">
          <h2>Nhà cung cấp và dịch vụ</h2>
          <form
            className="business-form"
            onSubmit={(event) => save(event, "partners", partner)}
          >
            <label>
              Loại đối tác
              <select
                value={partner.type}
                onChange={(event) =>
                  setPartner({ ...partner, type: event.target.value })
                }
              >
                {Object.entries(partnerTypes).map(([key, label]) => (
                  <option
                    key={key}
                    value={key}
                  >
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {(
              [
                ["name", "Tên đối tác"],
                ["contactName", "Người liên hệ"],
                ["phone", "Điện thoại"],
                ["email", "Email"],
                ["address", "Địa chỉ"],
                ["notes", "Ghi chú"]
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  required={key === "name"}
                  type={key === "email" ? "email" : "text"}
                  value={partner[key]}
                  onChange={(event) =>
                    setPartner({ ...partner, [key]: event.target.value })
                  }
                />
              </label>
            ))}
            {partner.type === "guide" && (
              <label>
                ID tài khoản hướng dẫn viên
                <input
                  value={partner.accountId}
                  onChange={(event) =>
                    setPartner({ ...partner, accountId: event.target.value })
                  }
                />
              </label>
            )}
            <label>
              Trạng thái
              <select
                value={partner.status}
                onChange={(event) =>
                  setPartner({ ...partner, status: event.target.value })
                }
              >
                <option value="active">Hoạt động</option>
                <option value="inactive">Tạm dừng</option>
              </select>
            </label>
            <button disabled={busy}>Lưu đối tác</button>
            {editing && (
              <button
                type="button"
                onClick={reset}
              >
                Hủy sửa
              </button>
            )}
          </form>
          {data.partners.map((item) => (
            <article
              key={item.id}
              className="business-row"
            >
              <strong>{item.name}</strong> · {partnerTypes[item.type]} ·{" "}
              {item.phone}
              {actions("partners", item.id, () =>
                setPartner(partnerFields(item))
              )}
            </article>
          ))}
        </section>
      )}
      {tab === "calendar" && (
        <OperationCalendar
          assignments={data.assignments}
          tours={data.tours}
          partners={data.partners}
        />
      )}
      {tab === "supplier-management" && (
        <SupplierManagement
          partners={data.partners}
          services={data.services || []}
          contracts={data.contracts || []}
        />
      )}
      {tab === "assignments" && (
        <section className="panel workflow-panel">
          <h2>Phân công dịch vụ theo tour</h2>
          <form
            className="business-form"
            onSubmit={(event) => save(event, "assignments", assignment)}
          >
            {tourFields(assignment, (fields) =>
              setAssignment({ ...assignment, ...fields })
            )}
            <label>
              Dịch vụ
              <input
                required
                value={assignment.service}
                onChange={(event) =>
                  setAssignment({ ...assignment, service: event.target.value })
                }
              />
            </label>
            <label>
              Ngày phục vụ
              <input
                required
                type="date"
                value={assignment.serviceDate}
                onChange={(event) =>
                  setAssignment({
                    ...assignment,
                    serviceDate: event.target.value
                  })
                }
              />
            </label>
            <label>
              Trạng thái
              <select
                value={assignment.status}
                onChange={(event) =>
                  setAssignment({ ...assignment, status: event.target.value })
                }
              >
                <option value="pending">Chờ xác nhận</option>
                <option value="confirmed">Đã xác nhận</option>
                <option value="cancelled">Đã hủy</option>
              </select>
            </label>
            <label>
              Ghi chú
              <input
                value={assignment.notes}
                onChange={(event) =>
                  setAssignment({ ...assignment, notes: event.target.value })
                }
              />
            </label>
            <button disabled={busy}>Lưu phân công</button>
            {editing && (
              <button
                type="button"
                onClick={reset}
              >
                Hủy sửa
              </button>
            )}
          </form>
          {data.assignments.map((item) => (
            <article
              key={item.id}
              className="business-row"
            >
              <strong>{tourName(item.tourId)}</strong> ·{" "}
              {partnerName(item.partnerId)} · {item.service} ·{" "}
              {item.serviceDate.slice(0, 10)} · {item.status}
              {actions("assignments", item.id, () =>
                setAssignment(assignmentFields(item))
              )}
            </article>
          ))}
        </section>
      )}
      {tab === "expenses" && (
        <section className="panel workflow-panel">
          <h2>Chi phí từng tour</h2>
          <form
            className="business-form"
            onSubmit={(event) => save(event, "expenses", expense)}
          >
            {tourFields(expense, (fields) =>
              setExpense({ ...expense, ...fields })
            )}
            <label>
              Khoản chi
              <input
                required
                value={expense.title}
                onChange={(event) =>
                  setExpense({ ...expense, title: event.target.value })
                }
              />
            </label>
            {(
              [
                ["planned", "Dự toán"],
                ["actual", "Chi phí thực tế"]
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  required
                  type="number"
                  min={0}
                  step={1}
                  value={expense[key]}
                  onChange={(event) =>
                    setExpense({
                      ...expense,
                      [key]: Number(event.target.value)
                    })
                  }
                />
              </label>
            ))}
            <label>
              Ngày ghi nhận
              <input
                required
                type="date"
                value={expense.incurredAt}
                onChange={(event) =>
                  setExpense({ ...expense, incurredAt: event.target.value })
                }
              />
            </label>
            <label>
              Ghi chú
              <input
                value={expense.notes}
                onChange={(event) =>
                  setExpense({ ...expense, notes: event.target.value })
                }
              />
            </label>
            <button disabled={busy}>Lưu chi phí</button>
            {editing && (
              <button
                type="button"
                onClick={reset}
              >
                Hủy sửa
              </button>
            )}
          </form>
          {data.expenses.map((item) => (
            <article
              key={item.id}
              className="business-row"
            >
              <strong>{tourName(item.tourId)}</strong> · {item.title} ·{" "}
              {money(item.actual)}
              {actions("expenses", item.id, () =>
                setExpense(expenseFields(item))
              )}
            </article>
          ))}
        </section>
      )}
      {tab === "receivables" && <Receivables />}
      {tab === "payables" && (
        <PartnerPayables
          partners={data.partners}
          tours={data.tours}
        />
      )}
      {tab === "report" && (
        <section className="panel workflow-panel">
          <h2>Báo cáo kinh doanh</h2>
          <div className="business-form">
            <label>
              Từ ngày
              <input
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setReport(null);
                }}
              />
            </label>
            <label>
              Đến trước ngày
              <input
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                  setReport(null);
                }}
              />
            </label>
            <button
              disabled={busy}
              onClick={() => void loadReport()}
            >
              Xem báo cáo
            </button>
            <button
              disabled={!report || exportingReport || busy}
              onClick={() => void exportReport()}
            >
              {exportingReport ? "Đang tạo file…" : "Tải báo cáo Excel"}
            </button>
          </div>
          {report && (
            <>
              <p>
                File Excel gồm tổng quan tài chính, số liệu theo tháng và kết
                quả theo từng tour trong kỳ đã chọn.
              </p>
              <div className="metric-grid">
                {(
                  [
                    ["revenue", "Doanh thu"],
                    ["planned", "Dự toán"],
                    ["actual", "Chi phí"],
                    ["profit", "Lợi nhuận"]
                  ] as const
                ).map(([key, label]) => (
                  <div
                    className="metric-card"
                    key={key}
                  >
                    <span>{label}</span>
                    <strong className="metric-value">
                      {money(report.totals[key])}
                    </strong>
                  </div>
                ))}
              </div>
              <h3>Doanh thu theo tháng</h3>
              {report.months.map((month) => (
                <div
                  className="business-row"
                  key={month._id}
                >
                  {month._id} · {money(month.revenue)} doanh thu ·{" "}
                  {month.orders} đơn · {money(month.profit)} lợi nhuận
                  <div
                    className="business-bar"
                    style={{
                      width:
                        Math.max(
                          1,
                          (month.revenue /
                            Math.max(
                              1,
                              ...report.months.map((item) => item.revenue)
                            )) *
                            100
                        ) + "%"
                    }}
                  />
                </div>
              ))}
              <h3>Lợi nhuận theo tour</h3>
              {report.tours.map((row) => (
                <div
                  className="business-row"
                  key={row.tourId}
                >
                  <strong>{row.name}</strong>
                  <p>
                    Doanh thu {money(row.revenue)} · Chi phí {money(row.actual)}{" "}
                    · Lợi nhuận {money(row.profit)}
                  </p>
                </div>
              ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}
