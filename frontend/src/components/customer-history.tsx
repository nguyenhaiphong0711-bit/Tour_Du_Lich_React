"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";

type Order = {
  id: string;
  code: string;
  total: number;
  paidAmount?: number;
  paymentStatus: string;
  status: string;
  createdAt: string;
};
type History = { orders: Order[]; orderCount: number };

export default function CustomerHistory({ phone }: { phone: string }) {
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await api<History>("/admin/operations/customer/" + phone);
      setHistory(result.data || null);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không tải được lịch sử."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel workflow-panel">
      <h3>Lịch sử đặt tour theo số điện thoại</h3>
      <button
        type="button"
        disabled={busy || !/^0[0-9]{9}$/.test(phone)}
        onClick={() => void load()}
      >
        Xem lịch sử
      </button>
      {error && <p role="alert">{error}</p>}
      {history && (
        <>
          <p>{history.orderCount} đơn · Hiển thị tối đa 50 đơn gần nhất</p>
          {history.orders.map((order) => (
            <article
              className="business-row"
              key={order.id}
            >
              <Link href={"/admin/order/edit/" + order.id}>{order.code}</Link>
              <p>
                {order.status} · {order.paymentStatus} ·{" "}
                {order.total.toLocaleString("vi-VN")} ₫
              </p>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
