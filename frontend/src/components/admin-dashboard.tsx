import Link from "next/link";
import type { PageData, AdminOrder } from "@/types/api";
import { money } from "./tours";
import RevenueChart from "./revenue-chart";

export default function AdminDashboard({ data }: { data: PageData }) {
  const overview = (data.overview || {}) as Record<string, number>;
  const canViewOrders = data.permissions?.includes("order-view");
  const statuses = [{ key: "doneOrders", label: "Hoàn thành" }, { key: "pendingOrders", label: "Chờ xử lý" }, { key: "cancelledOrders", label: "Đã hủy" }];
  const orders = (data.recentOrders || []) as AdminOrder[];
  return <>
    <div className="grid metrics">{[["totalRevenue", "Doanh thu đã thanh toán"], ["totalOrder", "Tổng đơn đặt tour"], ["activeTours", "Tour đang mở bán"], ["pendingOrders", "Đơn chờ xử lý"]].map(([key, label]) => <div className="panel" key={key}><span className="muted">{label}</span><p className="price">{key === "totalRevenue" ? money(overview[key]) : Number(overview[key] || 0).toLocaleString("vi-VN")}</p></div>)}</div>
    <div className="detail"><RevenueChart /><section className="panel"><h2>Tình trạng đơn hàng</h2>{statuses.map(status => <div key={status.key} className="status-summary"><div className="row between"><span>{status.label}</span><strong>{overview[status.key] || 0}</strong></div><meter min="0" max={overview.totalOrder || 1} value={overview[status.key] || 0}>{overview[status.key] || 0}</meter></div>)}{canViewOrders && <Link href="/admin/order/list">Quản lý đơn đặt tour →</Link>}</section></div>
    <section className="panel"><div className="row between"><h2>Đơn hàng gần đây</h2>{canViewOrders && <Link href="/admin/order/list">Xem tất cả</Link>}</div>
      {canViewOrders ? <div className="table-wrap"><table><thead><tr><th>Mã đơn / khách hàng</th><th>Chuyến đi</th><th>Tổng tiền</th><th>Thanh toán</th><th>Trạng thái</th><th>Ngày đặt</th></tr></thead><tbody>{orders.map(order => <tr key={order.id}><td><Link href={`/admin/order/edit/${order.id}`}>{order.code}</Link><p>{order.fullName}</p></td><td>{order.items?.[0]?.name || "Tour chưa xác định"}<p className="muted">{order.items?.length || 0} tour</p></td><td>{money(order.total || 0)}</td><td>{order.paymentStatus === "paid" ? "Đã thanh toán" : "Chưa thanh toán"}</td><td>{({ initial: "Đang xử lý", done: "Hoàn thành", cancel: "Đã hủy" } as Record<string, string>)[order.status] || order.status}</td><td>{order.createdAt ? new Date(order.createdAt).toLocaleDateString("vi-VN") : "—"}</td></tr>)}</tbody></table>{!orders.length && <p>Chưa có đơn đặt tour.</p>}</div> : <p>Tài khoản chưa có quyền xem chi tiết đơn hàng.</p>}
    </section>
  </>;
}
