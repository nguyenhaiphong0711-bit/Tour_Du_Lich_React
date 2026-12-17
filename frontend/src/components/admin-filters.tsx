"use client";
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import type { PageData } from "@/types/api";

export default function AdminFilters({ path, resource, data }: { path: string; resource: string; data: PageData }) {
  const search = useSearchParams();
  const [start, setStart] = useState(search.get("startDate") || "");
  const [end, setEnd] = useState(search.get("endDate") || "");
  const fullFilter = !path.endsWith("trash");
  const catalog = fullFilter && ["tour", "category"].includes(resource);
  const accounts = resource === "setting/account-admin";
  const orders = fullFilter && resource === "order";
  const authors = Array.isArray(data.accountAdminList) ? data.accountAdminList as { id: string; fullName: string }[] : [];
  return <form className="panel form-grid" action={`/admin/${path}`}>
    <label>Từ khóa<input name="keyword" placeholder="Tìm kiếm…" defaultValue={search.get("keyword") || ""} /></label>
    {(catalog || orders || accounts) && <label>Trạng thái<select aria-label="Trạng thái" name="status" defaultValue={search.get("status") || ""}>
      <option value="">Tất cả</option>{accounts && <option value="initial">Khởi tạo</option>}
      {orders ? <><option value="initial">Đang xử lý</option><option value="done">Hoàn thành</option><option value="cancel">Đã hủy</option></> : <><option value="active">Hoạt động</option><option value="inactive">Tạm dừng</option></>}
    </select></label>}
    {catalog && resource === "tour" && <label>Danh mục<select aria-label="Danh mục" name="category" defaultValue={search.get("category") || ""}>
      <option value="">Tất cả</option>{data.categoryList?.map(category => <option key={category.id} value={category.id}>{category.name}{category.status === "inactive" ? " (Tạm dừng)" : ""}</option>)}
    </select></label>}
    {catalog && <label>Người tạo<select aria-label="Người tạo" name="createdBy" defaultValue={search.get("createdBy") || ""}>
      <option value="">Tất cả</option>{authors.map(author => <option key={author.id} value={author.id}>{author.fullName}</option>)}
    </select></label>}
    {orders && <>
      <label>Thanh toán<select aria-label="Thanh toán" name="paymentStatus" defaultValue={search.get("paymentStatus") || ""}><option value="">Tất cả</option><option value="unpaid">Chưa thanh toán</option><option value="paid">Đã thanh toán</option></select></label>
      <label>Phương thức<select aria-label="Phương thức" name="paymentMethod" defaultValue={search.get("paymentMethod") || ""}><option value="">Tất cả</option><option value="money">Tiền mặt</option><option value="bank">Chuyển khoản</option><option value="vnpay">VNPay</option><option value="zalopay">ZaloPay</option><option value="momo">MoMo (đơn cũ)</option></select></label>
      <label>Đối soát<select aria-label="Đối soát" name="paymentReview" defaultValue={search.get("paymentReview") || ""}><option value="">Tất cả</option><option value="true">Cần đối soát</option></select></label>
    </>}
    {(catalog || orders) && <>
      <label>Ngày tạo từ<input name="startDate" type="date" value={start} max={end || undefined} onChange={event => setStart(event.target.value)} /></label>
      <label>Ngày tạo đến<input name="endDate" type="date" value={end} min={start || undefined} onChange={event => setEnd(event.target.value)} /></label>
    </>}
    <div className="row full"><button type="submit">Lọc danh sách</button><Link className="button secondary" href={`/admin/${path}`}>Xóa bộ lọc</Link></div>
  </form>;
}
