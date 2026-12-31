"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";

type OrderItem = {
  name: string;
  departureDate?: string | null;
  quantityAdult: number;
  quantityChildren: number;
  quantityBaby: number;
};

type Order = {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  status: string;
  createdAt: string;
  items: OrderItem[];
  total?: number;
  paidAmount?: number;
  paymentStatus?: string;
};

type Profile = {
  phone: string;
  name: string;
  preferences?: string;
  followUpAt?: string | null;
  followUpStatus?: string;
  pipelineStage?: string;
  source?: string;
  ownerName?: string;
  lastContactAt?: string | null;
};

type Payment = {
  orderId: string;
  orderCode: string;
  total: number;
  paidAmount: number;
  refundedAmount: number;
  paymentStatus: string;
  paymentMethod: string;
  paidAt?: string | null;
  status: string;
  transactions: {
    provider: string;
    amount: number;
    status: string;
    paidAt?: string | null;
    createdAt: string;
  }[];
};

type CRM360 = {
  profile?: Profile;
  summary: {
    totalOrders: number;
    completedTours: number;
    averageRating: number;
    reviewCount: number;
    openComplaints: number;
    availablePoints?: number;
    availableVouchers?: number;
    totalSpend?: number;
  };
  orders: Order[];
  orderCount: number;
  page: number;
  pageCount: number;
  pageSize: number;
  permissions?: string[];
  points?: {
    earned: number;
    spent: number;
    available: number;
    history: {
      id: string;
      title?: string;
      points?: number;
      couponCode?: string;
      orderCode?: string;
      status?: string;
      createdAt?: string;
      occurredAt?: string;
    }[];
  };
  vouchers?: {
    availableCount: number;
    personal: {
      id: string;
      code: string;
      percent: number;
      expiresAt: string;
      available: boolean;
    }[];
    campaigns: {
      id: string;
      code: string;
      percent: number;
      expiresAt: string;
      claimed: boolean;
      canUse: boolean;
      status: string;
    }[];
  };
  reviews?: {
    averageRating: number;
    total: number;
    items: {
      id: string;
      targetTitle: string;
      content: string;
      rating: number | null;
      orderCode: string;
      createdAt: string;
    }[];
  };
  complaints?: {
    id: string;
    code: string;
    subject: string;
    category: string;
    status: string;
    priority: string;
    dueAt?: string | null;
    response?: string;
    orderCode: string;
    createdAt: string;
  }[];
  careHistory?: {
    id: string;
    targetTitle: string;
    reviewRating: number;
    reviewContent: string;
    status: string;
    priority: string;
    dueAt?: string | null;
    resolution?: string;
    complaintId: string;
    orderCode: string;
    createdAt: string;
  }[];
  appointments?: {
    current: { action: string; at: string; lastContactAt?: string | null }[];
    history: {
      action: string;
      createdAt: string;
      after?: Record<string, unknown> | null;
    }[];
  };
  notes?: { text: string; updatedAt?: string | null };
  payments?: Payment[];
  paymentHistoryTruncated?: boolean;
  relatedRecordsTruncated?: boolean;
};

const orderStatus: Record<string, string> = {
  initial: "Chờ xử lý",
  done: "Hoàn thành",
  cancel: "Đã hủy"
};

const paymentStatus: Record<string, string> = {
  unpaid: "Chưa thanh toán",
  paid: "Đã thanh toán"
};

const money = (value: number) =>
  new Intl.NumberFormat("vi-VN").format(Number(value) || 0) + " ₫";

const dateTime = (value?: string | null) => {
  if (!value) return "Chưa có";
  return new Date(value).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh"
  });
};

const stageName: Record<string, string> = {
  lead: "Tiềm năng",
  contacted: "Đang tư vấn",
  qualified: "Đủ điều kiện",
  proposal: "Đã báo giá",
  won: "Đã đặt tour",
  lost: "Không tiếp tục"
};

const statusName: Record<string, string> = {
  pending: "Chờ tiếp nhận",
  processing: "Đang xử lý",
  resolved: "Đã giải quyết",
  rejected: "Đã từ chối",
  new: "Mới tiếp nhận",
  watch: "Theo dõi",
  in_progress: "Đang chăm sóc",
  closed: "Đã đóng",
  done: "Đã gọi"
};

const tabs = [
  ["overview", "Tổng quan"],
  ["orders", "Đơn đặt tour"],
  ["payments", "Thanh toán"],
  ["rewards", "Điểm & voucher"],
  ["reviews", "Đánh giá"],
  ["complaints", "Khiếu nại"],
  ["care", "Chăm sóc"],
  ["appointments", "Lịch hẹn"],
  ["notes", "Ghi chú nội bộ"]
] as const;

export default function CustomerHistory({ phone }: { phone: string }) {
  const [history, setHistory] = useState<CRM360 | null>(null);
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState("overview");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async (targetPage = 1) => {
    setBusy(true);
    setError("");
    try {
      const result = await api<CRM360>(
        "/admin/operations/customer/" +
          encodeURIComponent(phone) +
          "/360?page=" +
          targetPage
      );
      if (!result.data) {
        throw new Error("Không nhận được hồ sơ khách hàng.");
      }
      setHistory(result.data);
      setPage(result.data.page);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Không tải được hồ sơ khách hàng."
      );
    } finally {
      setBusy(false);
    }
  };

  const canOperate = Boolean(
    history?.permissions?.some((permission) =>
      ["operations-manage", "setting-manage"].includes(permission)
    )
  );
  const canViewFinance = Boolean(
    history?.permissions?.some((permission) =>
      ["finance-reconcile", "business-manage", "setting-manage"].includes(
        permission
      )
    )
  );
  const visibleTabs = tabs.filter(([key]) =>
    key === "payments" ? canViewFinance : key === "overview" || canOperate
  );

  return (
    <section
      className="panel workflow-panel customer-history-panel customer-360-panel"
      aria-labelledby="customer-history-heading"
    >
      <div className="customer-history-heading">
        <div>
          <h3 id="customer-history-heading">Hồ sơ khách hàng 360°</h3>
          <p>
            Đơn đặt tour, chăm sóc và quyền lợi liên quan đến số điện thoại.
          </p>
        </div>
        <button
          type="button"
          disabled={busy || !/^0[0-9]{9}$/.test(phone)}
          onClick={() => void load(1)}
        >
          {busy ? "Đang tải..." : "Xem lịch sử"}
        </button>
      </div>

      {busy && (
        <p
          className="customer-history-loading"
          role="status"
          aria-live="polite"
        >
          Đang tải hồ sơ khách hàng...
        </p>
      )}
      {error && <p role="alert">{error}</p>}

      {history && (
        <>
          <div className="customer-360-identity">
            <strong>{history.profile?.name || "Khách hàng"}</strong>
            <span>{history.profile?.phone || phone}</span>
            {canOperate && history.profile?.ownerName && (
              <span>Nhân viên phụ trách: {history.profile.ownerName}</span>
            )}
            {canOperate && history.profile?.pipelineStage && (
              <span>
                Giai đoạn:{" "}
                {stageName[history.profile.pipelineStage] ||
                  history.profile.pipelineStage}
              </span>
            )}
          </div>

          <div
            className="customer-360-tabs"
            role="tablist"
            aria-label="Mục hồ sơ khách hàng"
          >
            {visibleTabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={tab === key ? "is-active" : ""}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "overview" && (
            <div className="customer-360-summary">
              <article>
                <span>Tổng số đơn</span>
                <strong>{history.summary.totalOrders}</strong>
              </article>
              {canOperate && (
                <article>
                  <span>Tour hoàn thành</span>
                  <strong>{history.summary.completedTours}</strong>
                </article>
              )}
              {canViewFinance && (
                <article>
                  <span>Chi tiêu thực tế</span>
                  <strong>{money(history.summary.totalSpend || 0)}</strong>
                </article>
              )}
              {canOperate && (
                <article>
                  <span>Điểm khả dụng</span>
                  <strong>{history.summary.availablePoints || 0}</strong>
                </article>
              )}
              {canOperate && (
                <article>
                  <span>Voucher khả dụng</span>
                  <strong>{history.summary.availableVouchers || 0}</strong>
                </article>
              )}
              {canOperate && (
                <article>
                  <span>Khiếu nại đang xử lý</span>
                  <strong>{history.summary.openComplaints}</strong>
                </article>
              )}
              {canOperate && (
                <article>
                  <span>Đánh giá trung bình</span>
                  <strong>
                    {history.summary.averageRating.toFixed(1)} / 5
                  </strong>
                </article>
              )}
              {canOperate && history.relatedRecordsTruncated && (
                <p>
                  Hồ sơ có nhiều hơn 5.000 đơn; một số lịch sử liên quan chưa
                  được tải vào hồ sơ này.
                </p>
              )}
            </div>
          )}

          {tab === "orders" && canOperate && (
            <>
              <p className="customer-history-count">
                Tổng cộng {history.orderCount} đơn
                {history.orderCount > 0 &&
                  " · Trang " + page + "/" + history.pageCount}
              </p>
              {history.orders.length === 0 ? (
                <p
                  className="customer-history-empty"
                  role="status"
                >
                  Chưa có đơn đặt tour theo số điện thoại này.
                </p>
              ) : (
                <div className="customer-history-list">
                  {history.orders.map((order) => (
                    <article
                      className="business-row customer-history-order"
                      key={order.id}
                    >
                      <div className="customer-history-order-heading">
                        <Link href={"/admin/order/edit/" + order.id}>
                          {order.code}
                        </Link>
                        <time dateTime={order.createdAt}>
                          {dateTime(order.createdAt)}
                        </time>
                      </div>
                      <p>
                        {order.fullName} · {order.phone}
                      </p>
                      <p>{orderStatus[order.status] || order.status}</p>
                      {order.items.map((item, index) => (
                        <p
                          className="customer-history-tour"
                          key={order.id + "-tour-" + index}
                        >
                          {item.name || "Tour"} · {item.quantityAdult} người
                          lớn, {item.quantityChildren} trẻ em,{" "}
                          {item.quantityBaby} em bé
                          {item.departureDate &&
                            " · Khởi hành " +
                              new Date(item.departureDate).toLocaleDateString(
                                "vi-VN"
                              )}
                        </p>
                      ))}
                    </article>
                  ))}
                </div>
              )}
              {history.pageCount > 1 && (
                <nav
                  className="customer-history-pagination"
                  aria-label="Phân trang lịch sử đặt tour"
                >
                  <button
                    type="button"
                    disabled={busy || page <= 1}
                    onClick={() => void load(page - 1)}
                  >
                    Trang trước
                  </button>
                  <span>
                    Trang {page} / {history.pageCount}
                  </span>
                  <button
                    type="button"
                    disabled={busy || page >= history.pageCount}
                    onClick={() => void load(page + 1)}
                  >
                    Trang sau
                  </button>
                </nav>
              )}
            </>
          )}

          {tab === "payments" && canViewFinance && (
            <div className="customer-360-list">
              {(history.payments || []).length === 0 ? (
                <p className="customer-history-empty">
                  Chưa có lịch sử thanh toán.
                </p>
              ) : (
                (history.payments || []).map((payment) => (
                  <article
                    className="customer-360-row"
                    key={payment.orderId}
                  >
                    <strong>{payment.orderCode}</strong>
                    <span>
                      {paymentStatus[payment.paymentStatus] ||
                        payment.paymentStatus}{" "}
                      · {orderStatus[payment.status] || payment.status}
                    </span>
                    <span>
                      Đã thu {money(payment.paidAmount)} · Hoàn{" "}
                      {money(payment.refundedAmount)} · Tổng{" "}
                      {money(payment.total)}
                    </span>
                    <span>
                      {payment.paymentMethod || "Chưa chọn phương thức"} ·{" "}
                      {dateTime(payment.paidAt)}
                    </span>
                    {payment.transactions.map((transaction, index) => (
                      <small key={payment.orderId + "-tx-" + index}>
                        {transaction.provider} · {money(transaction.amount)} ·{" "}
                        {transaction.status} ·{" "}
                        {dateTime(transaction.paidAt || transaction.createdAt)}
                      </small>
                    ))}
                  </article>
                ))
              )}
              {history.paymentHistoryTruncated && (
                <p>Đang hiển thị tối đa 200 đơn gần nhất.</p>
              )}
            </div>
          )}

          {tab === "rewards" && canOperate && (
            <div className="customer-360-list">
              <p>
                Đã tích {history.points?.earned || 0} điểm · Đã dùng{" "}
                {history.points?.spent || 0} · Còn{" "}
                {history.points?.available || 0}
              </p>
              <h4>Voucher cá nhân</h4>
              {(history.vouchers?.personal || []).map((voucher) => (
                <article
                  className="customer-360-row"
                  key={voucher.id}
                >
                  <strong>{voucher.code}</strong>
                  <span>
                    {voucher.percent}% · Hạn {dateTime(voucher.expiresAt)} ·{" "}
                    {voucher.available
                      ? "Khả dụng"
                      : "Đã dùng, giữ chỗ hoặc hết hạn"}
                  </span>
                </article>
              ))}
              <h4>Voucher chiến dịch</h4>
              {(history.vouchers?.campaigns || []).map((voucher) => (
                <article
                  className="customer-360-row"
                  key={voucher.id}
                >
                  <strong>{voucher.code}</strong>
                  <span>
                    {voucher.percent}% · Hạn {dateTime(voucher.expiresAt)} ·{" "}
                    {voucher.canUse
                      ? "Khả dụng"
                      : voucher.claimed
                        ? voucher.status
                        : "Chưa lưu vào tài khoản"}
                  </span>
                </article>
              ))}
              <h4>Lịch sử điểm và voucher</h4>
              {(history.points?.history || []).map((event) => (
                <article
                  className="customer-360-row"
                  key={event.id}
                >
                  <span>{event.title || event.couponCode || event.id}</span>
                  <span>
                    {event.points === undefined
                      ? event.status || ""
                      : event.points + " điểm"}{" "}
                    · {event.orderCode ? "Đơn " + event.orderCode + " · " : ""}
                    {dateTime(event.createdAt || event.occurredAt)}
                  </span>
                </article>
              ))}
            </div>
          )}

          {tab === "reviews" && canOperate && (
            <div className="customer-360-list">
              <p>
                {history.reviews?.averageRating.toFixed(1) || "0.0"} / 5 ·{" "}
                {history.reviews?.total || 0} đánh giá xác thực
              </p>
              {(history.reviews?.items || []).length === 0 ? (
                <p className="customer-history-empty">
                  Chưa có đánh giá gắn với đơn của khách.
                </p>
              ) : (
                (history.reviews?.items || []).map((review) => (
                  <article
                    className="customer-360-row"
                    key={review.id}
                  >
                    <strong>
                      {review.targetTitle} · {review.rating ?? "—"} sao
                    </strong>
                    <span>
                      {review.orderCode
                        ? "Đơn " + review.orderCode + " · "
                        : ""}
                      {dateTime(review.createdAt)}
                    </span>
                    <p>{review.content}</p>
                  </article>
                ))
              )}
            </div>
          )}

          {tab === "complaints" && canOperate && (
            <div className="customer-360-list">
              {(history.complaints || []).length === 0 ? (
                <p className="customer-history-empty">Chưa có khiếu nại.</p>
              ) : (
                (history.complaints || []).map((complaint) => (
                  <article
                    className="customer-360-row"
                    key={complaint.id}
                  >
                    <strong>
                      {complaint.code || "Khiếu nại"} · {complaint.subject}
                    </strong>
                    <span>
                      {complaint.category} ·{" "}
                      {statusName[complaint.status] || complaint.status} ·{" "}
                      {complaint.priority}
                    </span>
                    <span>
                      {complaint.orderCode
                        ? "Đơn " + complaint.orderCode + " · "
                        : ""}
                      Gửi {dateTime(complaint.createdAt)} · Hạn{" "}
                      {dateTime(complaint.dueAt)}
                    </span>
                    {complaint.response && (
                      <p>Phản hồi: {complaint.response}</p>
                    )}
                  </article>
                ))
              )}
            </div>
          )}

          {tab === "care" && canOperate && (
            <div className="customer-360-list">
              {(history.careHistory || []).length === 0 ? (
                <p className="customer-history-empty">
                  Chưa có hồ sơ chăm sóc sau đánh giá.
                </p>
              ) : (
                (history.careHistory || []).map((care) => (
                  <article
                    className="customer-360-row"
                    key={care.id}
                  >
                    <strong>
                      {care.targetTitle} · {care.reviewRating} sao
                    </strong>
                    <span>
                      {statusName[care.status] || care.status} · Ưu tiên{" "}
                      {care.priority} · Hạn {dateTime(care.dueAt)}
                    </span>
                    {care.orderCode && <span>Đơn {care.orderCode}</span>}
                    <p>{care.reviewContent}</p>
                    {care.resolution && (
                      <small>Kết quả: {care.resolution}</small>
                    )}
                  </article>
                ))
              )}
            </div>
          )}

          {tab === "appointments" && canOperate && (
            <div className="customer-360-list">
              <h4>Lịch gọi hiện tại</h4>
              {history.profile?.followUpAt ? (
                <article className="customer-360-row">
                  <strong>
                    {statusName[history.profile.followUpStatus || ""] ||
                      history.profile.followUpStatus}
                  </strong>
                  <span>
                    Hẹn {dateTime(history.profile.followUpAt)} · Liên hệ gần
                    nhất {dateTime(history.profile.lastContactAt)}
                  </span>
                </article>
              ) : (
                <p className="customer-history-empty">Chưa có lịch gọi lại.</p>
              )}
              <h4>Lịch sử cập nhật lịch hẹn</h4>
              {(history.appointments?.history || []).map((event, index) => (
                <article
                  className="customer-360-row"
                  key={event.action + "-" + index}
                >
                  <strong>
                    {event.action === "customer.followup.completed"
                      ? "Đã hoàn tất cuộc gọi"
                      : "Đã đổi lịch gọi"}
                  </strong>
                  <span>{dateTime(event.createdAt)}</span>
                </article>
              ))}
            </div>
          )}

          {tab === "notes" && canOperate && (
            <div className="customer-360-notes">
              <h4>Ghi chú nội bộ</h4>
              <p>{history.notes?.text || "Chưa có ghi chú nội bộ."}</p>
              {history.notes?.updatedAt && (
                <small>Cập nhật {dateTime(history.notes.updatedAt)}</small>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
