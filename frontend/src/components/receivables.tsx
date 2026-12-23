"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";

type Receivable = {
  id: string;
  code: string;
  fullName: string;
  total: number;
  paidAmount?: number;
  balance: number;
  balanceDueAt?: string;
};
type Result = { items: Receivable[]; count: number; balance: number };
const money = (value: number) => value.toLocaleString("vi-VN") + " ₫";

export default function Receivables() {
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Result | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const result = await api<Result>(
      "/admin/business/receivables?filter=" + filter + "&page=" + page
    );
    setData(result.data || null);
  }, [filter, page]);

  useEffect(() => {
    setData(null);
    setError("");
    void load().catch((error) => setError(error.message));
  }, [load]);

  return (
    <section className="panel workflow-panel">
      <h2>Công nợ khách hàng</h2>
      <label>
        Lọc công nợ
        <select
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="all">Tất cả chưa thanh toán đủ</option>
          <option value="overdue">Quá hạn</option>
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <p>
            {data.count} đơn · Tổng còn thu {money(data.balance)}
          </p>
          {data.items.map((item) => (
            <article
              key={item.id}
              className="business-row"
            >
              <Link href={"/admin/order/edit/" + item.id}>{item.code}</Link>
              <p>
                {item.fullName} · Còn thu {money(item.balance)}
              </p>
              <p>
                Đã thu {money(item.paidAmount || 0)} / {money(item.total)}
              </p>
              <p>
                Hạn thanh toán ·{" "}
                {item.balanceDueAt
                  ? new Date(item.balanceDueAt).toLocaleDateString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh"
                    })
                  : "Chưa có"}
              </p>
            </article>
          ))}
          <button
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Trang trước
          </button>
          <span> Trang {page} </span>
          <button
            disabled={page * 30 >= data.count}
            onClick={() => setPage(page + 1)}
          >
            Trang sau
          </button>
        </>
      )}
    </section>
  );
}
