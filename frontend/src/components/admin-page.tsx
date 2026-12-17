"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { listConfig, menu } from "@/lib/admin-config";
import type { PageData, AdminOrder, PaymentRecord } from "@/types/api";
import AdminForm from "./admin-form";
import AuthForm from "./auth-form";
import CouponForm from "./coupon-form";
import RevenueChart from "./revenue-chart";
import AdminFilters from "./admin-filters";
import OrderDetail from "./order-detail";

type Row = Record<string, unknown>;
const display = (value: unknown) => value === null || value === undefined ? "—" : typeof value === "object" ? Array.isArray(value) ? value.length.toString() : "—" : String(value);

export default function AdminPage({ path }: { path: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const query = search.toString();
  const [data, setData] = useState<PageData>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const isAuth = path.startsWith("account/");
  const load = useCallback(async (message = "") => {
    setNotice(message);
    if(isAuth) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await api(`/admin/${path}${query ? `?${query}` : ""}`);
      if(result.redirect && result.redirect.startsWith("/admin")) {
        router.replace(result.redirect);
        return;
      }
      setData(result.data || {});
      setSelected([]);
    } catch(error) {
      const message = error instanceof Error ? error.message : "Chưa tải được dữ liệu.";
      setError(message);
      if(error instanceof ApiError && error.status === 401) {
        router.replace("/admin/account/login");
      }
    } finally {
      setLoading(false);
    }
  }, [path, query, router, isAuth]);
  useEffect(() => { void load(); }, [load]);
  if(isAuth) {
    return <AuthForm action={path.split("/")[1]} />;
  }
  const permissions = data.permissions || [];
  const resource = path.split("/").slice(0, path.startsWith("setting/") ? 2 : 1).join("/");
  const config = listConfig[resource];
  const rows = config && Array.isArray(data[config.key]) ? data[config.key] as Row[] : [];
  const isList = path.endsWith("list") || path.endsWith("trash");
  const isForm = path.includes("/create") || path.includes("/edit") || ["setting/website-info", "setting/branding", "profile/change-password"].includes(path);
  const mutate = async (url: string, body = {}, method = "PATCH") => {
    try {
      const result = await api(url, { method, body: JSON.stringify(body) });
      await load(result.message || "Đã cập nhật.");
    } catch(error) {
      setError(error instanceof Error ? error.message : "Chưa thực hiện được thao tác.");
    }
  };
  return <div className="admin"><aside className="sidebar">{menu.filter(item => !item.permission || permissions.includes(item.permission)).map(item => <Link key={item.path} className={path === item.path ? "active" : ""} href={`/admin/${item.path}`}>{item.label}</Link>)}
    <button className="secondary" onClick={async () => {
      try {
        await api("/admin/account/logout", { method: "POST", body: "{}" });
        router.replace("/admin/account/login");
      } catch(error) {
        setError(error instanceof Error ? error.message : "Chưa đăng xuất được.");
      }
    }}>Đăng xuất</button></aside><section>
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status" className="success">{notice}</p>}
    {loading ? <p role="status">Đang tải…</p> : !error && <><div className="row between"><h1>{data.pageTitle || "Quản trị"}</h1>
      {isList && config?.edit && config.createPermission && permissions.includes(config.createPermission) && <Link className="button" href={`/admin/${config.edit}/create`}>Tạo mới</Link>}</div>
      {path === "dashboard" && <><div className="grid">{Object.entries((data.overview || {}) as Row).filter(([key]) => key !== "_id").map(([key, value]) => <div className="panel" key={key}><span className="muted">{({ totalTour: "Tổng tour", totalOrder: "Tổng đơn", totalRevenue: "Doanh thu", totalUser: "Khách hàng", pendingOrders: "Đang xử lý", doneOrders: "Hoàn thành", cancelledOrders: "Đã hủy", activeTours: "Tour đang mở bán", tour: "Tour", order: "Đơn hàng", revenue: "Doanh thu", user: "Khách hàng" } as Record<string, string>)[key] || key}</span><p className="price">{display(value)}</p></div>)}</div><RevenueChart /><h2>Đơn hàng gần đây</h2><div className="panel">{((data.recentOrders || []) as Row[]).map(order => <p key={display(order.id)}><Link href={`/admin/order/edit/${order.id}`}>{display(order.code)} · {display(order.fullName)} · {display(order.total)} đ</Link></p>)}</div></>}
      {resource === "coupon" && <CouponForm refresh={message => void load(message)} />}
      {isList && config && <><AdminFilters key={`${path}?${query}`} path={path} resource={resource} data={data} />
        {resource === "tour" && <p><Link href="/admin/tour/list">Danh sách tour</Link> · {permissions.includes("tour-trash") && <Link href="/admin/tour/trash">Thùng rác</Link>}</p>}
        {["tour", "category"].includes(resource) && <form className="panel row" onSubmit={event => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("action");
          if(selected.length && (value !== "delete" || window.confirm("Chuyển các bản ghi đã chọn vào trạng thái đã xóa?"))) {
            void mutate(`/admin/${resource}/change-multi`, { value, ids: selected });
          }
        }}><span>{selected.length} đã chọn</span><select name="action" aria-label="Thao tác hàng loạt" style={{ width: "auto" }}>
          {permissions.includes(`${resource}-edit`) && <><option value="active">Hoạt động</option><option value="inactive">Tạm dừng</option></>}
          {permissions.includes(`${resource}-delete`) && <option value="delete">Chuyển vào thùng rác</option>}
          {resource === "tour" && permissions.includes("tour-trash") && <option value="undo">Khôi phục</option>}
        </select><button disabled={!selected.length}>Áp dụng</button></form>}
        <div className="panel table-wrap"><table><thead><tr>{["tour", "category"].includes(resource) && <th>Chọn</th>}{config.columns.map(([key, label]) => <th key={key}>{label}</th>)}<th>Thao tác</th></tr></thead><tbody>{rows.map((row, index) => <tr key={display(row.id || row._id || index)}>{["tour", "category"].includes(resource) && <td><input type="checkbox" aria-label={`Chọn ${display(row.name)}`} checked={selected.includes(String(row.id || row._id))} onChange={event => { const id = String(row.id || row._id); setSelected(event.target.checked ? [...selected, id] : selected.filter(item => item !== id)); }} /></td>}{config.columns.map(([key]) => <td key={key}>{key === "name" && typeof row.avatar === "string" && row.avatar && <img src={row.avatar} alt="" />} {display(row[key])}</td>)}<td>
          {config.edit && config.editPermission && permissions.includes(config.editPermission) && <Link href={`/admin/${config.edit}/edit/${row.id || row._id}`}>Mở</Link>}
          {config.edit && resource !== "order" && !path.endsWith("trash") && permissions.includes(resource.startsWith("setting/") ? "setting-manage" : `${resource}-delete`) && <button className="secondary" onClick={() => { if(window.confirm("Chuyển bản ghi này vào trạng thái đã xóa?")) { void mutate(`/admin/${resource}/delete/${row.id || row._id}`); } }}>Xóa</button>}
          {resource === "contact" && permissions.includes("contact-delete") && <button className="secondary" onClick={() => { if(window.confirm("Xóa liên hệ này?")) { void mutate(`/admin/contact/delete/${row.id || row._id}`); } }}>Xóa</button>}
          {resource === "coupon" && <button className="secondary" onClick={() => void mutate(`/admin/coupon/${row.id || row._id}`, { status: row.status === "active" ? "inactive" : "active" })}>{row.status === "active" ? "Tạm dừng" : "Kích hoạt"}</button>}
          {resource === "tour" && path.endsWith("trash") && permissions.includes("tour-delete") && <button className="danger" onClick={() => {
            if(window.confirm(`Xóa vĩnh viễn tour "${display(row.name)}"? Thao tác này không thể khôi phục.`)) {
              void mutate(`/admin/tour/destroy/${row.id || row._id}`, {}, "DELETE");
            }
          }}>Xóa vĩnh viễn</button>}
          {resource === "tour" && path.endsWith("trash") && permissions.includes("tour-trash") && <button className="secondary" onClick={() => void mutate(`/admin/tour/undo/${row.id}`)}>Khôi phục</button>}
        </td></tr>)}</tbody></table>{!rows.length && <p>Chưa có dữ liệu.</p>}</div>
        <div className="pagination">{Array.from({ length: Number(data.pagination?.totalPage || 1) }, (_, index) => <Link key={index} href={`?${new URLSearchParams({ ...Object.fromEntries(search), page: String(index + 1) })}`}>{index + 1}</Link>)}</div></>}
      {path.startsWith("order/edit/") && data.orderDetail !== undefined && <OrderDetail order={data.orderDetail as AdminOrder} payments={(data.payments || []) as PaymentRecord[]} />}
      {isForm && <AdminForm key={path + String((data.tourDetail || {}).updatedAt || "")} path={path} data={data} refresh={message => void load(message)} />}
      {path === "setting/list" && <div className="panel stack">{menu.filter(item => item.path.startsWith("setting/")).map(item => <Link key={item.path} href={`/admin/${item.path}`}>{item.label} →</Link>)}</div>}
    </>}
  </section></div>;
}
