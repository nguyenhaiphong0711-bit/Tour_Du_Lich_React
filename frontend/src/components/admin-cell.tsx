import { money } from "./tours";

const labels: Record<string, string> = { active: "Hoạt động", inactive: "Tạm dừng", initial: "Đang xử lý", done: "Hoàn thành", cancel: "Đã hủy", paid: "Đã thanh toán", unpaid: "Chưa thanh toán", money: "Tiền mặt", bank: "Chuyển khoản", vnpay: "VNPay", zalopay: "ZaloPay", momo: "MoMo (đơn cũ)" };
export default function AdminCell({ name, value, row = {} }: { name: string; value: unknown; row?: Record<string, unknown> }) {
  if(name === "stock") {
    return <><strong>{Number(row.stockAdult || 0)} người lớn</strong><p className="muted">Trẻ em: {Number(row.stockChildren || 0)} · Em bé: {Number(row.stockBaby || 0)}</p></>;
  }
  if(name === "audit") {
    return <><span>{String(row.updatedByFullName || "—")}</span><p className="muted">{String(row.updatedAtFormat || row.updatedAtDate || "—")}</p><p className="muted">Tạo: {String(row.createdByFullName || "—")} · {String(row.createdAtFormat || "—")}</p>{row.deletedByFullName ? <p className="muted">Xóa: {String(row.deletedByFullName)} · {String(row.deletedAtFormat || "—")}</p> : null}</>;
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
    return <span className={`badge badge-${String(value)}`}>{name === "status" && value === "initial" && row.email ? "Khởi tạo" : labels[String(value)] || String(value)}</span>;
  }
  return <>{typeof value === "object" ? "—" : String(value)}</>;
}
