import { money } from "./tours";

const labels: Record<string, string> = { active: "Hoạt động", inactive: "Tạm dừng", initial: "Đang xử lý", done: "Hoàn thành", cancel: "Đã hủy", paid: "Đã thanh toán", unpaid: "Chưa thanh toán", money: "Tiền mặt", bank: "Chuyển khoản", vnpay: "VNPay", zalopay: "ZaloPay", momo: "MoMo (đơn cũ)" };
export default function AdminCell({ name, value, row = {} }: { name: string; value: unknown; row?: Record<string, unknown> }) {
  if(name === "avatar") {
    return <img className="inner-avatar" src={String(value || "/assets/images/tour-placeholder.svg")} alt="" />;
  }
  if(name === "name" && ["tour", "category"].includes(String(row.resource))) {
    return <div className="tour-identity"><img src={String(row.avatar || "/assets/images/tour-placeholder.svg")} alt="" /><div><span className="cell-primary">{String(value || "")}</span><div className="cell-secondary">{row.resource === "tour" ? String(row.categoryName || "Chưa có danh mục") : row.parent ? "Danh mục con" : "Danh mục gốc"}</div>{row.resource === "tour" && <div className="tour-meta"><span>{String(row.departureDateFormat || "Chưa có lịch")}</span>{row.time ? <span>· {String(row.time)}</span> : null}</div>}</div></div>;
  }
  if(["createdByFullName", "updatedByFullName", "deletedByFullName"].includes(name)) {
    const date = name === "createdByFullName" ? row.createdAtFormat : name === "updatedByFullName" ? row.updatedAtFormat : row.deletedAtFormat;
    return <><div className="cell-primary">{String(value || "—")}</div><div className="cell-secondary">{String(date || "")}</div></>;
  }
  if(name === "stock") {
    return <><strong>{Number(row.stockAdult || 0)} người lớn</strong><p className="muted">Trẻ em: {Number(row.stockChildren || 0)} · Em bé: {Number(row.stockBaby || 0)}</p></>;
  }
  if(name === "audit") {
    return <><div className="cell-primary">{String(row.updatedAtDate || "—")}</div><div className="cell-secondary">{String(row.updatedByFullName || "—")}</div></>;
  }
  if(name === "priceNewAdult") {
    return <><strong>{money(Number(value || 0))}</strong>{Number(row.priceAdult) > Number(value) && <p className="muted"><del>{money(Number(row.priceAdult))}</del></p>}<p className="muted">Trẻ em: {money(Number(row.priceNewChildren || 0))}</p><p className="muted">Em bé: {money(Number(row.priceNewBaby || 0))}</p></>;
  }
  if(value === null || value === undefined || value === "") {
    return <>—</>;
  }
  if(["priceNewAdult", "total", "paidTotal", "minTotal", "maxDiscount"].includes(name)) {
    return <>{name === "maxDiscount" && Number(value) === 0 ? "Không giới hạn" : money(Number(value))}</>;
  }
  if(["createdAt", "lastOrder", "expiresAt"].includes(name)) {
    const date = new Date(String(value));
    return <>{Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("vi-VN")}</>;
  }
  if(["status", "paymentStatus", "paymentMethod"].includes(name)) {
    return <span className={`badge ${["active", "done", "paid"].includes(String(value)) ? "badge-green" : ["inactive", "cancel"].includes(String(value)) ? "badge-muted" : "badge-orange"}`}>{name === "status" && value === "initial" && row.email ? "Khởi tạo" : labels[String(value)] || String(value)}</span>;
  }
  return <>{typeof value === "object" ? "—" : String(value)}</>;
}
