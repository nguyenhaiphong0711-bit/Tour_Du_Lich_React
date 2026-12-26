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
  total: number;
  paidAmount: number;
  paymentStatus: string;
  status: string;
  createdAt: string;
  items: OrderItem[];
};

type History = {
  orders: Order[];
  orderCount: number;
  page: number;
  pageSize: number;
  pageCount: number;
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

export default function CustomerHistory({ phone }: { phone: string }) {
  const [history, setHistory] = useState<History | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async (targetPage = 1) => {
    setBusy(true);
    setError("");
    try {
      const result = await api<History>(
        "/admin/operations/customer/" +
          encodeURIComponent(phone) +
          "?page=" +
          targetPage
      );
      if (!result.data) {
        throw new Error("Không nhận được dữ liệu lịch sử khách hàng.");
      }
      setHistory(result.data);
      setPage(result.data.page);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không tải được lịch sử."
      );
    } finally {
      setBusy(false);
    }
  };

  const pageCount = history?.pageCount || 0;

  return (
    <section
      className="panel workflow-panel customer-history-panel"
      aria-labelledby="customer-history-heading"
    >
      <div className="customer-history-heading">
        <div>
          <h3 id="customer-history-heading">
            Lịch sử đặt tour theo số điện thoại
          </h3>
          <p>Tra cứu đơn website và đơn được liên kết với tài khoản khách.</p>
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
          Đang tải lịch sử đặt tour...
        </p>
      )}

      {error && <p role="alert">{error}</p>}

      {history && (
        <>
          <p className="customer-history-count">
            Tổng cộng {history.orderCount} đơn
            {history.orderCount > 0 &&
              " · Trang " + page + "/" + pageCount}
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
                      {new Date(order.createdAt).toLocaleString("vi-VN")}
                    </time>
                  </div>
                  <p>
                    {order.fullName} · {order.phone}
                  </p>
                  <p>
                    {orderStatus[order.status] || order.status} ·{" "}
                    {paymentStatus[order.paymentStatus] || order.paymentStatus}
                  </p>
                  <p>
                    Đã thu {order.paidAmount.toLocaleString("vi-VN")} ₫ · Tổng{" "}
                    {order.total.toLocaleString("vi-VN")} ₫
                  </p>
                  {order.items.map((item, index) => (
                    <p
                      className="customer-history-tour"
                      key={order.id + "-tour-" + index}
                    >
                      {item.name || "Tour"} · {item.quantityAdult} người lớn,{" "}
                      {item.quantityChildren} trẻ em, {item.quantityBaby} em bé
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

          {pageCount > 1 && (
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
                Trang {page} / {pageCount}
              </span>
              <button
                type="button"
                disabled={busy || page >= pageCount}
                onClick={() => void load(page + 1)}
              >
                Trang sau
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
