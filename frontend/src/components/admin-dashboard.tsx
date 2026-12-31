import Link from "next/link";
import type { CSSProperties } from "react";
import type { PageData, AdminOrder } from "@/types/api";
import { money } from "./tours";
import RevenueChart from "./revenue-chart";
import Icon from "./icon";
import DashboardExportButton from "./dashboard-export-button";

const dashboardDate = (value?: string | Date | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "Chưa đặt hạn";

export default function AdminDashboard({ data }: { data: PageData }) {
  const overview = (data.overview || {}) as Record<string, number>;
  const canViewOrders = data.permissions?.includes("order-view");
  const workflow = (data.workflowSummary || {}) as {
    complaints?: { open?: number; overdue?: number; urgent?: number };
    reviewCare?: { open?: number; overdue?: number };
    crm?: { followUpsDue?: number; pipeline?: Record<string, number> };
    waitlist?: { waiting?: number; offered?: number; contacted?: number };
    guideFeedback?: {
      total?: number;
      averageRating?: number;
      lowRating?: number;
    };
  };
  const permissions = data.permissions || [];
  const executive = (data.executiveSummary || {}) as {
    settledFinance?: {
      settledDepartures?: number;
      revenue?: number;
      actualExpenses?: number;
      profit?: number;
    } | null;
    tourFill?: {
      soldPassengers?: number;
      capacity?: number;
      rate?: number;
    } | null;
    topTours?: Array<{
      tourId: string;
      name: string;
      passengers: number;
      orderCount: number;
    }>;
    customers?: {
      newCustomers30Days?: number;
      returningCustomers30Days?: number;
    } | null;
    salesStaff?: Array<{
      accountId: string;
      name: string;
      quotes: number;
      converted: number;
      conversionRate: number;
      convertedValue: number;
    }>;
    upcomingDepartures?: Array<{
      tourName: string;
      departureDate: string;
      remainingSeats: number;
    }>;
    actions?: Array<{
      type: string;
      title: string;
      dueAt: string | null;
      priority: string;
      href: string;
    }>;
  };
  const canOpen = (permission: string) =>
    permissions.includes(permission) || permissions.includes("setting-manage");
  const workflowCards = [
    {
      label: "Khiếu nại đang xử lý",
      value: Number(workflow.complaints?.open || 0).toLocaleString("vi-VN"),
      detail: `${workflow.complaints?.overdue || 0} quá hạn · ${workflow.complaints?.urgent || 0} khẩn cấp`,
      href: "/admin/operations/list",
      permission: "operations-manage"
    },
    {
      label: "Chăm sóc đánh giá thấp",
      value: Number(workflow.reviewCare?.open || 0).toLocaleString("vi-VN"),
      detail: `${workflow.reviewCare?.overdue || 0} hồ sơ quá hạn`,
      href: "/admin/review/care",
      permission: "operations-manage"
    },
    {
      label: "Lịch gọi khách đến hạn",
      value: Number(workflow.crm?.followUpsDue || 0).toLocaleString("vi-VN"),
      detail: `${workflow.crm?.pipeline?.lead || 0} khách ở giai đoạn tiềm năng`,
      href: "/admin/operations/list",
      permission: "operations-manage"
    },
    {
      label: "Khách đang chờ chỗ tour",
      value: Number(workflow.waitlist?.waiting || 0).toLocaleString("vi-VN"),
      detail: `${workflow.waitlist?.offered || 0} đang giữ chỗ · ${workflow.waitlist?.contacted || 0} đã liên hệ`,
      href: "/admin/business/waitlist",
      permission: "business-manage"
    },
    {
      label: "Chất lượng hướng dẫn viên",
      value: workflow.guideFeedback?.total
        ? Number(workflow.guideFeedback.averageRating || 0).toFixed(1) + "/5"
        : "—",
      detail: `${workflow.guideFeedback?.total || 0} đánh giá · ${workflow.guideFeedback?.lowRating || 0} đánh giá thấp`,
      href: "/admin/guide-feedback",
      permission: "operations-manage"
    }
  ];
  const visibleWorkflowCards = workflowCards.filter((item) =>
    canOpen(item.permission)
  );
  const statuses = [
    { key: "doneOrders", label: "Hoàn thành", color: "green" },
    { key: "pendingOrders", label: "Chờ xử lý", color: "amber" },
    { key: "cancelledOrders", label: "Đã hủy", color: "muted" }
  ];
  const orders = (data.recentOrders || []) as AdminOrder[];
  return (
    <>
      <div className="metric-grid">
        {[
          [
            "totalRevenue",
            "Doanh thu đã thanh toán",
            "wallet",
            "indigo",
            "Không bao gồm đơn đã hủy"
          ],
          [
            "totalOrder",
            "Tổng đơn đặt tour",
            "orders",
            "blue",
            "Tất cả đơn chưa xóa"
          ],
          [
            "activeTours",
            "Tour đang mở bán",
            "map",
            "green",
            "Còn chỗ và chưa qua ngày khởi hành"
          ],
          ["pendingOrders", "Đơn chờ xử lý", "clock", "amber", "Xem danh sách"]
        ].map(([key, label, icon, color, note]) => (
          <div
            className="metric-card"
            key={key}
          >
            <div className="metric-top">
              <span>{label}</span>
              <div className={`metric-icon ${color}`}>
                <Icon name={icon} />
              </div>
            </div>
            <strong className="metric-value">
              {key === "totalRevenue"
                ? money(overview[key])
                : Number(overview[key] || 0).toLocaleString("vi-VN")}
            </strong>
            <div className="metric-note">
              {key === "totalRevenue" && (
                <span className="indicator indicator-success" />
              )}
              {key === "pendingOrders" && canViewOrders ? (
                <Link href="/admin/order/list?status=initial">{note}</Link>
              ) : (
                note
              )}
            </div>
          </div>
        ))}
      </div>
      <section className="panel dashboard-executive-panel">
        <div className="panel-heading">
          <div>
            <h2>Điều hành doanh nghiệp</h2>
            <p className="panel-description">
              Số liệu lấy từ đơn đã thanh toán, lịch khởi hành và quyết toán đã
              xác nhận.
            </p>
          </div>
          <DashboardExportButton />
        </div>
        <div className="dashboard-executive-metrics">
          {executive.settledFinance && (
            <article>
              <span>Lợi nhuận đã quyết toán</span>
              <strong>{money(executive.settledFinance.profit || 0)}</strong>
              <small>
                {executive.settledFinance.settledDepartures || 0} chuyến đã chốt
                quyết toán
              </small>
            </article>
          )}
          {executive.tourFill && (
            <article>
              <span>Tỷ lệ lấp đầy lịch đang mở</span>
              <strong>
                {Number(executive.tourFill.rate || 0).toLocaleString("vi-VN")} %
              </strong>
              <small>
                {executive.tourFill.soldPassengers || 0} khách đã đặt / sức chứa
                tính được {executive.tourFill.capacity || 0}
              </small>
            </article>
          )}
          {executive.customers && (
            <>
              <article>
                <span>Khách mới · 30 ngày</span>
                <strong>
                  {Number(
                    executive.customers.newCustomers30Days || 0
                  ).toLocaleString("vi-VN")}
                </strong>
                <small>Lần thanh toán đầu tiên trong 30 ngày gần nhất</small>
              </article>
              <article>
                <span>Khách quay lại · 30 ngày</span>
                <strong>
                  {Number(
                    executive.customers.returningCustomers30Days || 0
                  ).toLocaleString("vi-VN")}
                </strong>
                <small>Đã mua trước đó và phát sinh đơn trong 30 ngày</small>
              </article>
            </>
          )}
        </div>
        <div className="dashboard-executive-columns">
          {executive.topTours?.length ? (
            <section className="dashboard-executive-list">
              <h3>Tour bán chạy</h3>
              <div className="table-1">
                <table>
                  <thead>
                    <tr>
                      <th>Tour</th>
                      <th>Hành khách</th>
                      <th>Đơn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {executive.topTours.map((tour) => (
                      <tr key={tour.tourId}>
                        <td className="cell-primary">{tour.name}</td>
                        <td>{tour.passengers.toLocaleString("vi-VN")}</td>
                        <td>{tour.orderCount.toLocaleString("vi-VN")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
          {executive.salesStaff?.length ? (
            <section className="dashboard-executive-list">
              <h3>Hiệu quả nhân viên kinh doanh</h3>
              <div className="table-1">
                <table>
                  <thead>
                    <tr>
                      <th>Nhân viên</th>
                      <th>Báo giá</th>
                      <th>Chuyển đơn</th>
                      <th>Tỷ lệ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {executive.salesStaff.map((staff) => (
                      <tr key={staff.accountId}>
                        <td className="cell-primary">{staff.name}</td>
                        <td>{staff.quotes.toLocaleString("vi-VN")}</td>
                        <td>{staff.converted.toLocaleString("vi-VN")}</td>
                        <td>
                          {staff.conversionRate.toLocaleString("vi-VN")} %
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
          {executive.actions?.length ? (
            <section className="dashboard-executive-list">
              <h3>Việc cần xử lý</h3>
              <div className="dashboard-action-list">
                {executive.actions.map((item, index) => (
                  <Link
                    href={item.href}
                    key={item.type + ":" + item.title + ":" + index}
                  >
                    <span
                      className={item.priority === "urgent" ? "is-urgent" : ""}
                    >
                      {item.title}
                    </span>
                    <small>{dashboardDate(item.dueAt)}</small>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          {executive.upcomingDepartures?.length ? (
            <section className="dashboard-executive-list">
              <h3>Lịch khởi hành sắp tới</h3>
              <div className="dashboard-action-list">
                {executive.upcomingDepartures.map((item, index) => (
                  <div
                    key={item.tourName + ":" + item.departureDate + ":" + index}
                  >
                    <span>{item.tourName}</span>
                    <small>
                      {dashboardDate(item.departureDate)} · còn{" "}
                      {item.remainingSeats} chỗ
                    </small>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </section>
      {visibleWorkflowCards.length > 0 && (
        <section className="panel dashboard-workflow-panel">
          <div className="panel-heading">
            <div>
              <h2>Tiến độ nghiệp vụ</h2>
              <p className="panel-description">
                Số liệu vận hành thật; hồ sơ mẫu được loại khỏi KPI.
              </p>
            </div>
          </div>
          <div className="dashboard-workflow-grid">
            {visibleWorkflowCards.map((item) => (
              <Link
                className="dashboard-workflow-card"
                href={item.href}
                key={item.label}
              >
                <span>{item.label}</span>
                <strong>{item.value}</strong>
                <small>{item.detail}</small>
              </Link>
            ))}
          </div>
        </section>
      )}
      <div className="dashboard-grid">
        <RevenueChart />
        <section className="panel status-panel">
          <div className="panel-heading">
            <div>
              <h2>Tình trạng đơn hàng</h2>
              <p className="panel-description">Tổng hợp trên toàn hệ thống.</p>
            </div>
          </div>
          <div
            className="order-ring"
            style={
              {
                "--done": `${overview.totalOrder ? (overview.doneOrders / overview.totalOrder) * 100 : 0}%`,
                "--pending": `${overview.totalOrder ? ((overview.doneOrders + overview.pendingOrders) / overview.totalOrder) * 100 : 0}%`
              } as CSSProperties
            }
          >
            <div className="ring-center">
              <strong>{overview.totalOrder || 0}</strong>
              <span>đơn đặt tour</span>
            </div>
          </div>
          <div className="status-summary">
            {statuses.map((status) => (
              <div
                key={status.key}
                className="status-summary-row"
              >
                <span>
                  <i className={`status-dot ${status.color}`} />
                  {status.label}
                </span>
                <strong>{overview[status.key] || 0}</strong>
              </div>
            ))}
          </div>
          {canViewOrders && (
            <Link
              className="panel-footer-link"
              href="/admin/order/list"
            >
              Quản lý đơn đặt tour
              <Icon
                name="arrow"
                size={16}
              />
            </Link>
          )}
        </section>
      </div>
      <section className="panel recent-panel">
        <div className="panel-heading">
          <div>
            <h2>Đơn đặt tour gần đây</h2>
            <p className="panel-description">
              Những yêu cầu mới nhất từ khách hàng.
            </p>
          </div>
          {canViewOrders && (
            <Link
              className="btn btn-outline btn-sm"
              href="/admin/order/list"
            >
              Xem tất cả
              <Icon
                name="arrow"
                size={15}
              />
            </Link>
          )}
        </div>
        {canViewOrders ? (
          <>
            <p className="table-scroll-hint">
              Vuốt ngang để xem đầy đủ bảng đơn hàng.
            </p>
            <div className="table-1">
              <table>
                <thead>
                  <tr>
                    <th>Mã đơn / khách hàng</th>
                    <th>Chuyến đi</th>
                    <th>Tổng tiền</th>
                    <th>Thanh toán</th>
                    <th>Trạng thái</th>
                    <th>Ngày đặt</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link
                          className="cell-primary"
                          href={`/admin/order/edit/${order.id}`}
                        >
                          {order.code}
                        </Link>
                        <div className="cell-secondary">{order.fullName}</div>
                      </td>
                      <td>
                        <div className="cell-primary">
                          {order.items?.[0]?.name || "Tour chưa xác định"}
                        </div>
                        <div className="cell-secondary">
                          {order.items?.length || 0} tour trong đơn
                        </div>
                      </td>
                      <td className="money">{money(order.total || 0)}</td>
                      <td>
                        <span
                          className={`badge ${order.paymentStatus === "paid" ? "badge-green" : "badge-orange"}`}
                        >
                          {order.paymentStatus === "paid"
                            ? "Đã thanh toán"
                            : "Chưa thanh toán"}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${order.status === "done" ? "badge-green" : order.status === "cancel" ? "badge-muted" : "badge-orange"}`}
                        >
                          {(
                            {
                              initial: "Đang xử lý",
                              done: "Hoàn thành",
                              cancel: "Đã hủy"
                            } as Record<string, string>
                          )[order.status] || order.status}
                        </span>
                      </td>
                      <td className="cell-secondary">
                        {order.createdAt
                          ? new Date(order.createdAt).toLocaleDateString(
                              "vi-VN"
                            )
                          : "—"}
                      </td>
                    </tr>
                  ))}
                  {!orders.length && (
                    <tr>
                      <td
                        className="empty-cell"
                        colSpan={6}
                      >
                        Chưa có đơn đặt tour. Các đơn mới sẽ xuất hiện tại đây.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="empty-cell">
            Tài khoản chưa có quyền xem chi tiết đơn hàng.
          </p>
        )}
      </section>
    </>
  );
}
