import { Fragment } from "react";
import Icon from "./icon";
import Link from "next/link";
const money = (value: number) =>
  `${Number(value || 0).toLocaleString("vi-VN")}₫`;

const labels: Record<string, string> = {
  active: "Hoạt động",
  inactive: "Tạm dừng",
  initial: "Đang xử lý",
  done: "Hoàn thành",
  cancel: "Đã hủy",
  paid: "Đã thanh toán",
  unpaid: "Chưa thanh toán",
  money: "Tiền mặt",
  bank: "Chuyển khoản",
  vnpay: "VNPay",
  zalopay: "ZaloPay",
  momo: "MoMo (đơn cũ)"
};
export default function AdminCell({
  name,
  value,
  row = {}
}: {
  name: string;
  value: unknown;
  row?: Record<string, unknown>;
}) {
  if (name === "status" && row.resource === "order") {
    const info = (row.statusInfo || {}) as Record<string, string>;
    return (
      <span
        className={`badge badge-${info.color || (value === "cancel" ? "red" : value === "done" ? "green" : "orange")}`}
      >
        {info.label ||
          (value === "initial" ? "Khởi tạo" : labels[String(value)])}
      </span>
    );
  }
  if (name === "orderIdentity") {
    return (
      <>
        <Link
          className="cell-primary inner-code"
          href={String(row.editHref || "#")}
        >
          {String(row.code)}
        </Link>
        <div className="cell-primary">{String(row.fullName || "")}</div>
        <div className="cell-secondary">{String(row.phone || "")}</div>
        {row.paymentReview ? (
          <span className="badge badge-red">Cần đối soát</span>
        ) : null}
      </>
    );
  }
  if (name === "orderTours") {
    const items = (Array.isArray(row.items) ? row.items : []) as Record<
      string,
      unknown
    >[];
    return (
      <div className="order-tours">
        {items.map((item, index) => (
          <Fragment key={index}>
            <div className="cell-primary">
              {String(item.name || "Tour đã đặt")}
            </div>
            <div className="cell-secondary">
              {Number(item.quantityAdult || 0)} người lớn ·{" "}
              {Number(item.quantityChildren || 0)} trẻ em ·{" "}
              {Number(item.quantityBaby || 0)} em bé
            </div>
          </Fragment>
        ))}
      </div>
    );
  }
  if (name === "orderPayment") {
    return (
      <>
        <strong className="money">{money(Number(row.total || 0))}</strong>
        <div className="cell-secondary">
          {String(
            row.paymentMethodName || labels[String(row.paymentMethod)] || ""
          )}
        </div>
        <span
          className={`badge ${row.paymentStatus === "paid" ? "badge-green" : "badge-orange"}`}
        >
          {String(
            row.paymentStatusName || labels[String(row.paymentStatus)] || ""
          )}
        </span>
      </>
    );
  }
  if (name === "orderDate") {
    const date = row.createdAt ? new Date(String(row.createdAt)) : undefined;
    return (
      <>
        <div className="cell-primary">
          {String(
            row.createdAtDate ||
              (date
                ? date.toLocaleDateString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh"
                  })
                : "—")
          )}
        </div>
        <div className="cell-secondary">{String(row.createdAtTime || "")}</div>
      </>
    );
  }
  if (name === "avatar") {
    return (
      <img
        className="inner-avatar"
        src={String(value || "/assets/images/tour-placeholder.svg")}
        alt=""
      />
    );
  }
  if (name === "name" && row.trash) {
    return <>{String(value || "")}</>;
  }
  if (name === "percent") {
    return <>{Number(value || 0)}%</>;
  }
  if (name === "name" && ["tour", "category"].includes(String(row.resource))) {
    return (
      <div className="tour-identity">
        <img
          src={String(row.avatar || "/assets/images/tour-placeholder.svg")}
          alt=""
        />
        <div>
          {row.resource === "tour" && row.editHref ? (
            <Link
              className="cell-primary"
              href={String(row.editHref)}
            >
              {String(value || "")}
            </Link>
          ) : (
            <span className="cell-primary">{String(value || "")}</span>
          )}
          <div className="cell-secondary">
            {row.resource === "tour"
              ? String(row.categoryName || "Chưa có danh mục")
              : row.parent
                ? "Danh mục con"
                : "Danh mục gốc"}
          </div>
          {row.resource === "tour" && (
            <div className="tour-meta">
              <span>
                <Icon
                  name="calendar"
                  size={13}
                />
                {String(row.departureDateFormat || "Chưa có lịch")}
              </span>
              {row.time ? <span>· {String(row.time)}</span> : null}
            </div>
          )}
        </div>
      </div>
    );
  }
  if (
    ["createdByFullName", "updatedByFullName", "deletedByFullName"].includes(
      name
    )
  ) {
    const date =
      name === "createdByFullName"
        ? row.createdAtFormat
        : name === "updatedByFullName"
          ? row.updatedAtFormat
          : row.deletedAtFormat;
    return (
      <>
        <div className="cell-primary">{String(value || "—")}</div>
        <div className="cell-secondary">{String(date || "")}</div>
      </>
    );
  }
  if (name === "stock") {
    if (row.trash) {
      return (
        <>
          <div>NL: {Number(row.stockAdult || 0)}</div>
          <div>TE: {Number(row.stockChildren || 0)}</div>
          <div>EB: {Number(row.stockBaby || 0)}</div>
        </>
      );
    }
    return (
      <>
        <strong className="stock-count">{Number(row.stockAdult || 0)}</strong>
        <span className="cell-secondary"> người lớn</span>
        <div className="cell-secondary">
          TE: {Number(row.stockChildren || 0)} · EB:{" "}
          {Number(row.stockBaby || 0)}
        </div>
      </>
    );
  }
  if (name === "audit") {
    return (
      <>
        <div className="cell-primary">{String(row.updatedAtDate || "—")}</div>
        <div className="cell-secondary">
          {String(row.updatedByFullName || "—")}
        </div>
      </>
    );
  }
  if (name === "priceNewAdult") {
    if (row.trash) {
      return (
        <>
          <div>NL: {money(Number(value || 0))}</div>
          <div>TE: {money(Number(row.priceNewChildren || 0))}</div>
          <div>EB: {money(Number(row.priceNewBaby || 0))}</div>
        </>
      );
    }
    return (
      <>
        <strong className="money">{money(Number(value || 0))}</strong>
        {Number(row.priceAdult) > Number(value) && (
          <div className="cell-secondary old-price">
            {money(Number(row.priceAdult))}
          </div>
        )}
        <div className="cell-secondary">
          Trẻ em: {money(Number(row.priceNewChildren || 0))}
        </div>
      </>
    );
  }
  if (value === null || value === undefined || value === "") {
    return <>—</>;
  }
  if (
    ["priceNewAdult", "total", "paidTotal", "minTotal", "maxDiscount"].includes(
      name
    )
  ) {
    return (
      <>
        {name === "maxDiscount" && Number(value) === 0
          ? "Không giới hạn"
          : ["coupon", "user"].includes(String(row.resource))
            ? `${Number(value).toLocaleString("vi-VN")}đ`
            : money(Number(value))}
      </>
    );
  }
  if (["createdAt", "lastOrder", "expiresAt"].includes(name)) {
    const date = new Date(String(value));
    return (
      <>
        {Number.isNaN(date.getTime())
          ? "—"
          : name === "lastOrder"
            ? date.toLocaleDateString("vi-VN")
            : date.toLocaleString("vi-VN")}
      </>
    );
  }
  if (["status", "paymentStatus", "paymentMethod"].includes(name)) {
    return (
      <span
        className={`badge ${["active", "done", "paid"].includes(String(value)) ? "badge-green" : value === "inactive" && (row.trash || row.resource === "setting/account-admin") ? "badge-red" : ["inactive", "cancel"].includes(String(value)) ? "badge-muted" : "badge-orange"}`}
      >
        {name === "status" && value === "initial" && row.email
          ? "Khởi tạo"
          : labels[String(value)] || String(value)}
      </span>
    );
  }
  return <>{typeof value === "object" ? "—" : String(value)}</>;
}
