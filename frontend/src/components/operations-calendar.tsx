"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent
} from "react";
import { api } from "@/lib/api-client";

type TeamMember = {
  id: string;
  fullName: string;
  email: string;
  positionCompany?: string;
};
type Team = {
  id: string;
  name: string;
  status: "active" | "inactive";
  leader: TeamMember | null;
  members: TeamMember[];
};
type Account = TeamMember;
type Tour = { id: string; name: string };
type Partner = { id: string; name: string };
type StaffAccount = {
  id: string;
  fullName: string;
  email: string;
  positionCompany?: string;
};
type Departure = { id: string; tourId: string; departureDate: string };
type OperationNotification = {
  id: string;
  title: string;
  message: string;
  readAt: string | null;
};
type OperationReport = {
  teamName: string;
  summary: { total: number; completed: number; pending: number };
  employees: Array<{
    accountId: string;
    fullName: string;
    total: number;
    accepted: number;
    inProgress: number;
    completed: number;
    declined: number;
  }>;
};
type Assignment = {
  id: string;
  tourId: string;
  tourName: string;
  departureId: string;
  accountId: string;
  assigneeAccountId?: string;
  partnerId: string;
  assigneeName: string;
  service: string;
  serviceDate: string;
  status:
    | "pending"
    | "confirmed"
    | "accepted"
    | "in_progress"
    | "completed"
    | "declined"
    | "cancelled";
  notes?: string;
};
type TeamDraft = {
  name: string;
  leaderAccountId: string;
  memberAccountIds: string[];
  status: "active" | "inactive";
};
type AssignmentDraft = {
  tourId: string;
  departureId: string;
  assignee: string;
  service: string;
  serviceDate: string;
  status:
    | "pending"
    | "confirmed"
    | "accepted"
    | "in_progress"
    | "completed"
    | "declined"
    | "cancelled";
  notes: string;
};

const today = () =>
  new Date()
    .toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" })
    .slice(0, 10);
const emptyTeam = (): TeamDraft => ({
  name: "",
  leaderAccountId: "",
  memberAccountIds: [],
  status: "active"
});
const emptyAssignment = (): AssignmentDraft => ({
  tourId: "",
  departureId: "",
  assignee: "",
  service: "",
  serviceDate: today(),
  status: "pending",
  notes: ""
});
const statusLabels: Record<Assignment["status"], string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  accepted: "Đã nhận",
  in_progress: "Đang thực hiện",
  completed: "Hoàn thành",
  declined: "Từ chối",
  cancelled: "Đã hủy"
};

export default function OperationsCalendar({
  permissions,
  currentAccountId
}: {
  permissions: string[];
  currentAccountId: string;
}) {
  const isManager =
    permissions.includes("business-manage") ||
    permissions.includes("setting-manage");
  const isLeader = permissions.includes("calendar-team-manage");
  const canEdit = isManager || isLeader;
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [tours, setTours] = useState<Tour[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [departures, setDepartures] = useState<Departure[]>([]);
  const [filterStatus, setFilterStatus] = useState("active");
  const [query, setQuery] = useState("");
  const [teamDraft, setTeamDraft] = useState<TeamDraft>(emptyTeam);
  const [editingTeamId, setEditingTeamId] = useState("");
  const [assignmentDraft, setAssignmentDraft] =
    useState<AssignmentDraft>(emptyAssignment);
  const [editingAssignmentId, setEditingAssignmentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [notifications, setNotifications] = useState<OperationNotification[]>(
    []
  );
  const [report, setReport] = useState<OperationReport | null>(null);

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api<{
        assignments: Assignment[];
      }>("/admin/schedule/calendar?month=" + month);
      setAssignments(result.data?.assignments || []);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không tải được lịch điều hành."
      );
    } finally {
      setLoading(false);
    }
  }, [month]);

  const loadManagementData = useCallback(async () => {
    try {
      const [teamResult, catalogResult] = await Promise.all([
        api<{ teams: Team[] }>("/admin/schedule/teams"),
        canEdit
          ? api<{
              tours: Tour[];
              partners: Partner[];
              accounts: StaffAccount[];
              departures: Departure[];
            }>("/admin/schedule/catalogs")
          : Promise.resolve({ data: undefined })
      ]);
      setTeams(teamResult.data?.teams || []);
      setTours(catalogResult.data?.tours || []);
      setPartners(catalogResult.data?.partners || []);
      setStaffAccounts(catalogResult.data?.accounts || []);
      setDepartures(catalogResult.data?.departures || []);
      if (isManager) {
        const accountResult = await api<{ accounts: Account[] }>(
          "/admin/schedule/accounts"
        );
        setAccounts(accountResult.data?.accounts || []);
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không tải được danh sách đội."
      );
    }
  }, [canEdit, isManager]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  useEffect(() => {
    void loadManagementData();
  }, [loadManagementData]);

  const loadNotifications = useCallback(async () => {
    try {
      const result = await api<{ notifications: OperationNotification[] }>(
        "/admin/schedule/notifications"
      );
      setNotifications(result.data?.notifications || []);
    } catch {
      setNotifications([]);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const timer = window.setInterval(() => void loadNotifications(), 30000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  const respond = async (id: string, status: Assignment["status"]) => {
    setBusy(true);
    setError("");
    try {
      await api("/admin/schedule/assignments/" + id + "/response", {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      await Promise.all([loadCalendar(), loadNotifications()]);
      setNotice("Đã cập nhật tiến độ công việc.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không cập nhật được trạng thái."
      );
    } finally {
      setBusy(false);
    }
  };

  const loadReport = async () => {
    try {
      const result = await api<OperationReport>(
        "/admin/schedule/reports?month=" + month
      );
      setReport(result.data ?? null);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không tải được báo cáo đội."
      );
    }
  };

  const moveMonth = (amount: number) => {
    const [year, value] = month.split("-").map(Number);
    setMonth(
      new Date(Date.UTC(year, value - 1 + amount, 1)).toISOString().slice(0, 7)
    );
  };

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("vi");
    return assignments.filter((item) => {
      const statusMatches =
        filterStatus === "all" ||
        (filterStatus === "active" &&
          !["cancelled", "declined", "completed"].includes(item.status)) ||
        item.status === filterStatus;
      const textMatches =
        !term ||
        [item.tourName, item.assigneeName, item.service].some((value) =>
          value.toLocaleLowerCase("vi").includes(term)
        );
      return statusMatches && textMatches;
    });
  }, [assignments, filterStatus, query]);

  const saveTeam = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(
        "/admin/schedule/teams" + (editingTeamId ? "/" + editingTeamId : ""),
        {
          method: editingTeamId ? "PATCH" : "POST",
          body: JSON.stringify(teamDraft)
        }
      );
      setTeamDraft(emptyTeam());
      setEditingTeamId("");
      await loadManagementData();
      setNotice("Đã lưu thông tin đội.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không lưu được đội.");
    } finally {
      setBusy(false);
    }
  };

  const saveAssignment = async (event: FormEvent) => {
    event.preventDefault();
    const { assignee, ...assignment } = assignmentDraft;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(
        "/admin/schedule/assignments" +
          (editingAssignmentId ? "/" + editingAssignmentId : ""),
        {
          method: editingAssignmentId ? "PATCH" : "POST",
          body: JSON.stringify({
            ...assignment,
            accountId: assignee.startsWith("account:") ? assignee.slice(8) : "",
            partnerId: assignee.startsWith("partner:") ? assignee.slice(8) : ""
          })
        }
      );
      setAssignmentDraft(emptyAssignment());
      setEditingAssignmentId("");
      await loadCalendar();
      setNotice("Đã lưu phân công.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không lưu được phân công."
      );
    } finally {
      setBusy(false);
    }
  };

  const editAssignment = (item: Assignment) => {
    setEditingAssignmentId(item.id);
    setAssignmentDraft({
      tourId: item.tourId,
      departureId: item.departureId || "",
      assignee: item.accountId
        ? "account:" + item.accountId
        : "partner:" + item.partnerId,
      service: item.service,
      serviceDate: item.serviceDate.slice(0, 10),
      status: item.status,
      notes: item.notes || ""
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const removeAssignment = async (id: string) => {
    if (!window.confirm("Xóa phân công này khỏi lịch?")) return;
    setBusy(true);
    setError("");
    try {
      await api("/admin/schedule/assignments/" + id, { method: "DELETE" });
      await loadCalendar();
      setNotice("Đã xóa phân công.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không xóa được phân công."
      );
    } finally {
      setBusy(false);
    }
  };

  const editTeam = (team: Team) => {
    setEditingTeamId(team.id);
    setTeamDraft({
      name: team.name,
      leaderAccountId: team.leader?.id || "",
      memberAccountIds: team.members.map((item) => item.id),
      status: team.status
    });
  };

  const days = useMemo(() => {
    const grouped = new Map<string, Assignment[]>();
    for (const item of filtered) {
      const key = item.serviceDate.slice(0, 10);
      grouped.set(key, [...(grouped.get(key) || []), item]);
    }
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  return (
    <div className="business-page operations-calendar">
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

      {isManager && (
        <section className="panel workflow-panel calendar-team-panel">
          <div className="calendar-section-heading">
            <div>
              <span className="calendar-eyebrow">PHÂN CẤP NHÂN VIÊN</span>
              <h2>Đội và đội trưởng</h2>
              <p>Quản lý tạo đội, chọn đội trưởng và xếp nhân viên vào đội.</p>
            </div>
          </div>
          <form
            className="business-form"
            onSubmit={(event) => void saveTeam(event)}
          >
            <label>
              Tên đội
              <input
                required
                minLength={2}
                maxLength={100}
                value={teamDraft.name}
                onChange={(event) =>
                  setTeamDraft({ ...teamDraft, name: event.target.value })
                }
              />
            </label>
            <label htmlFor="calendar-team-leader">
              Đội trưởng
              <select
                id="calendar-team-leader"
                required
                value={teamDraft.leaderAccountId}
                onChange={(event) =>
                  setTeamDraft({
                    ...teamDraft,
                    leaderAccountId: event.target.value
                  })
                }
              >
                <option value="">Chọn đội trưởng</option>
                {accounts.map((account) => (
                  <option
                    key={account.id}
                    value={account.id}
                  >
                    {account.fullName} ·{" "}
                    {account.positionCompany || account.email}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Trạng thái đội
              <select
                value={teamDraft.status}
                onChange={(event) =>
                  setTeamDraft({
                    ...teamDraft,
                    status: event.target.value as TeamDraft["status"]
                  })
                }
              >
                <option value="active">Đang hoạt động</option>
                <option value="inactive">Tạm dừng</option>
              </select>
            </label>
            <fieldset className="calendar-member-picker">
              <legend>Nhân viên trong đội</legend>
              {accounts.map((account) => (
                <label key={account.id}>
                  <input
                    type="checkbox"
                    checked={teamDraft.memberAccountIds.includes(account.id)}
                    onChange={(event) =>
                      setTeamDraft({
                        ...teamDraft,
                        memberAccountIds: event.target.checked
                          ? [...teamDraft.memberAccountIds, account.id]
                          : teamDraft.memberAccountIds.filter(
                              (id) => id !== account.id
                            )
                      })
                    }
                  />
                  <span>
                    {account.fullName} ·{" "}
                    {account.positionCompany || account.email}
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="calendar-form-actions">
              <button disabled={busy}>
                {editingTeamId ? "Cập nhật đội" : "Tạo đội"}
              </button>
              {editingTeamId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTeamId("");
                    setTeamDraft(emptyTeam());
                  }}
                >
                  Hủy sửa
                </button>
              )}
            </div>
          </form>
          <div className="calendar-team-list">
            {!teams.length && (
              <p className="calendar-empty">Chưa có đội nào được tạo.</p>
            )}
            {teams.map((team) => (
              <article
                className="business-row"
                key={team.id}
              >
                <div className="calendar-team-summary">
                  <strong>{team.name}</strong>
                  <span>
                    {team.status === "active" ? "Đang hoạt động" : "Tạm dừng"}
                  </span>
                </div>
                <p>Đội trưởng: {team.leader?.fullName || "Chưa chọn"}</p>
                <p>
                  Nhân viên:{" "}
                  {team.members.map((item) => item.fullName).join(", ") ||
                    "Chưa xếp nhân viên"}
                </p>
                <button
                  type="button"
                  onClick={() => editTeam(team)}
                >
                  Sửa đội
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {!isManager && (
        <section className="panel workflow-panel calendar-team-summary-panel">
          <span className="calendar-eyebrow">ĐỘI CỦA TÔI</span>
          {teams.length ? (
            teams.map((team) => (
              <article key={team.id}>
                <h2>{team.name}</h2>
                <p>Đội trưởng: {team.leader?.fullName || "Chưa xác định"}</p>
                {isLeader && (
                  <p>
                    Nhân viên:{" "}
                    {team.members.map((item) => item.fullName).join(", ") ||
                      "Chưa có nhân viên"}
                  </p>
                )}
              </article>
            ))
          ) : (
            <p className="calendar-empty">Tài khoản chưa được xếp vào đội.</p>
          )}
        </section>
      )}

      {canEdit && (
        <section className="panel workflow-panel calendar-assignment-panel">
          <div className="calendar-section-heading">
            <div>
              <span className="calendar-eyebrow">
                {isManager ? "QUẢN LÝ TOÀN HỆ THỐNG" : "ĐỘI CỦA TÔI"}
              </span>
              <h2>
                {isManager
                  ? "Tạo và cập nhật phân công"
                  : "Phân công nhân viên trong đội"}
              </h2>
            </div>
          </div>
          <form
            className="business-form"
            onSubmit={(event) => void saveAssignment(event)}
          >
            <label htmlFor="calendar-assignment-tour">
              Tour
              <select
                id="calendar-assignment-tour"
                required
                value={assignmentDraft.tourId}
                onChange={(event) =>
                  setAssignmentDraft({
                    ...assignmentDraft,
                    tourId: event.target.value,
                    departureId: ""
                  })
                }
              >
                <option value="">Chọn tour</option>
                {tours.map((tour) => (
                  <option
                    key={tour.id}
                    value={tour.id}
                  >
                    {tour.name}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="calendar-assignment-assignee">
              Nhân viên/đối tác được phân công
              <select
                id="calendar-assignment-assignee"
                required
                value={assignmentDraft.assignee}
                onChange={(event) =>
                  setAssignmentDraft({
                    ...assignmentDraft,
                    assignee: event.target.value
                  })
                }
              >
                <option value="">Chọn nhân viên</option>
                <optgroup label="Nhân viên">
                  {staffAccounts.map((account) => (
                    <option
                      key={account.id}
                      value={"account:" + account.id}
                    >
                      {account.fullName} ·{" "}
                      {account.positionCompany || account.email}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Đối tác dịch vụ">
                  {partners.map((partner) => (
                    <option
                      key={partner.id}
                      value={"partner:" + partner.id}
                    >
                      {partner.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label>
              Lịch khởi hành
              <select
                value={assignmentDraft.departureId}
                onChange={(event) =>
                  setAssignmentDraft({
                    ...assignmentDraft,
                    departureId: event.target.value
                  })
                }
              >
                <option value="">Không gắn lịch cụ thể</option>
                {departures
                  .filter((item) => item.tourId === assignmentDraft.tourId)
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
            <label htmlFor="calendar-assignment-service">
              Dịch vụ/nhiệm vụ
              <input
                id="calendar-assignment-service"
                required
                minLength={2}
                maxLength={150}
                value={assignmentDraft.service}
                onChange={(event) =>
                  setAssignmentDraft({
                    ...assignmentDraft,
                    service: event.target.value
                  })
                }
              />
            </label>
            <label htmlFor="calendar-assignment-date">
              Ngày thực hiện
              <input
                id="calendar-assignment-date"
                required
                type="date"
                value={assignmentDraft.serviceDate}
                onChange={(event) =>
                  setAssignmentDraft({
                    ...assignmentDraft,
                    serviceDate: event.target.value
                  })
                }
              />
            </label>
            <label>
              Trạng thái
              <select
                value={assignmentDraft.status}
                onChange={(event) =>
                  setAssignmentDraft({
                    ...assignmentDraft,
                    status: event.target.value as AssignmentDraft["status"]
                  })
                }
              >
                <option value="pending">Chờ xác nhận</option>
                <option value="confirmed">Đã xác nhận</option>
                <option value="accepted">Đã nhận</option>
                <option value="in_progress">Đang thực hiện</option>
                <option value="completed">Hoàn thành</option>
                <option value="declined">Từ chối</option>
                <option value="accepted">Đã nhận</option>
                <option value="in_progress">Đang thực hiện</option>
                <option value="completed">Hoàn thành</option>
                <option value="declined">Từ chối</option>
                <option value="cancelled">Đã hủy</option>
              </select>
            </label>
            <label className="calendar-notes-field">
              Ghi chú điều phối
              <textarea
                maxLength={2000}
                value={assignmentDraft.notes}
                onChange={(event) =>
                  setAssignmentDraft({
                    ...assignmentDraft,
                    notes: event.target.value
                  })
                }
              />
            </label>
            <div className="calendar-form-actions">
              <button disabled={busy}>
                {editingAssignmentId ? "Cập nhật phân công" : "Tạo phân công"}
              </button>
              {editingAssignmentId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAssignmentId("");
                    setAssignmentDraft(emptyAssignment());
                  }}
                >
                  Hủy sửa
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      <section className="panel workflow-panel">
        <h2>Thông báo công việc</h2>
        {!notifications.length ? (
          <p>Chưa có thông báo mới.</p>
        ) : (
          notifications.map((item) => (
            <article
              key={item.id}
              className="calendar-assignment-row"
            >
              <div>
                <strong>{item.title}</strong>
                <p>{item.message}</p>
              </div>
              {!item.readAt && (
                <button
                  type="button"
                  onClick={async () => {
                    await api(
                      "/admin/schedule/notifications/" + item.id + "/read",
                      { method: "PATCH" }
                    );
                    await loadNotifications();
                  }}
                >
                  Đánh dấu đã đọc
                </button>
              )}
            </article>
          ))
        )}
      </section>
      {(isManager || isLeader) && (
        <section className="panel workflow-panel">
          <h2>Báo cáo đội theo tháng</h2>
          <button
            type="button"
            onClick={() => void loadReport()}
          >
            Tải báo cáo {month}
          </button>
          {report && (
            <>
              <p>
                {report.teamName}: {report.summary.total} phân công ·{" "}
                {report.summary.completed} hoàn thành · {report.summary.pending}{" "}
                chờ xử lý
              </p>
              <div className="calendar-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Nhân viên</th>
                      <th>Tổng</th>
                      <th>Đã nhận</th>
                      <th>Đang làm</th>
                      <th>Hoàn thành</th>
                      <th>Từ chối</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.employees.map((row) => (
                      <tr key={row.accountId}>
                        <td>{row.fullName}</td>
                        <td>{row.total}</td>
                        <td>{row.accepted}</td>
                        <td>{row.inProgress}</td>
                        <td>{row.completed}</td>
                        <td>{row.declined}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      <section className="panel workflow-panel calendar-month-panel">
        <div className="calendar-month-heading">
          <div>
            <span className="calendar-eyebrow">
              {isManager
                ? "TOÀN BỘ PHÂN CÔNG"
                : isLeader
                  ? "PHÂN CÔNG CỦA ĐỘI"
                  : "PHÂN CÔNG CÁ NHÂN"}
            </span>
            <h2>Lịch điều hành</h2>
            <p>Xem theo ngày, tháng và phạm vi quyền của tài khoản.</p>
          </div>
          <div className="calendar-month-controls">
            <button
              type="button"
              aria-label="Tháng trước"
              onClick={() => moveMonth(-1)}
            >
              ←
            </button>
            <input
              type="month"
              aria-label="Tháng điều hành"
              value={month}
              onChange={(event) =>
                event.target.value && setMonth(event.target.value)
              }
            />
            <button
              type="button"
              aria-label="Tháng sau"
              onClick={() => moveMonth(1)}
            >
              →
            </button>
          </div>
        </div>
        <div className="calendar-filters">
          <label>
            Tìm tour, người hoặc dịch vụ
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nhập từ khóa"
            />
          </label>
          <label>
            Trạng thái
            <select
              value={filterStatus}
              onChange={(event) => setFilterStatus(event.target.value)}
            >
              <option value="active">Đang hoạt động</option>
              <option value="all">Tất cả</option>
              <option value="pending">Chờ xác nhận</option>
              <option value="confirmed">Đã xác nhận</option>
              <option value="cancelled">Đã hủy</option>
            </select>
          </label>
        </div>
        <p className="calendar-result-count">
          {filtered.length} phân công trong tháng {month}
        </p>
        {loading && (
          <p
            className="calendar-loading"
            role="status"
          >
            Đang tải lịch điều hành…
          </p>
        )}
        {!loading && !filtered.length && (
          <p className="calendar-empty">
            Không có phân công phù hợp trong tháng này.
          </p>
        )}
        {!loading &&
          days.map(([day, rows]) => (
            <section
              className="calendar-day"
              key={day}
            >
              <h3>
                {new Date(day + "T12:00:00").toLocaleDateString("vi-VN", {
                  timeZone: "Asia/Ho_Chi_Minh",
                  weekday: "long",
                  day: "2-digit",
                  month: "long",
                  year: "numeric"
                })}
              </h3>
              {rows.map((item) => (
                <article
                  className="calendar-assignment-row"
                  key={item.id}
                >
                  <div className="calendar-assignment-main">
                    <strong>{item.tourName}</strong>
                    <span>
                      {item.assigneeName} · {item.service}
                    </span>
                    <small>
                      {item.serviceDate.slice(0, 10)} ·{" "}
                      {statusLabels[item.status]}
                    </small>
                    {item.notes && <p>{item.notes}</p>}
                  </div>
                  {!canEdit &&
                    item.assigneeAccountId === currentAccountId &&
                    item.status === "pending" && (
                      <div className="calendar-row-actions">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void respond(item.id, "accepted")}
                        >
                          Nhận việc
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void respond(item.id, "declined")}
                        >
                          Từ chối
                        </button>
                      </div>
                    )}
                  {!canEdit &&
                    item.assigneeAccountId === currentAccountId &&
                    item.status === "accepted" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void respond(item.id, "in_progress")}
                      >
                        Bắt đầu
                      </button>
                    )}
                  {!canEdit &&
                    item.assigneeAccountId === currentAccountId &&
                    item.status === "in_progress" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void respond(item.id, "completed")}
                      >
                        Hoàn thành
                      </button>
                    )}
                  {canEdit && (
                    <div className="calendar-row-actions">
                      <button
                        type="button"
                        onClick={() => editAssignment(item)}
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void removeAssignment(item.id)}
                      >
                        Xóa
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </section>
          ))}
      </section>
    </div>
  );
}
