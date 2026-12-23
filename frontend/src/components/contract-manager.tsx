"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type Order = { id: string; code: string; fullName: string; status: string };
type Contract = {
  id: string;
  code: string;
  terms: string;
  status: string;
  customerName: string;
};
type Result = { items: Contract[]; total: number };

export default function ContractManager({ orders }: { orders: Order[] }) {
  const [items, setItems] = useState<Contract[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [orderId, setOrderId] = useState("");
  const [terms, setTerms] = useState("");
  const [editing, setEditing] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await api<Result>(
      "/admin/operations/contracts?page=" + page
    );
    setItems(result.data?.items || []);
    setTotal(result.data?.total || 0);
  }, [page]);

  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [load]);

  const save = async (event: FormEvent, finalize = false) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await api(
        "/admin/operations/contracts" + (editing ? "/" + editing : ""),
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(
            editing ? { terms, finalize } : { orderId, terms }
          )
        }
      );
      setEditing("");
      setTerms("");
      setOrderId("");
      setMessage(finalize ? "Đã chốt hợp đồng." : "Đã lưu dự thảo.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel workflow-panel">
      <h2>Hợp đồng tour</h2>
      <form
        className="phone-order-grid"
        onSubmit={(event) => void save(event)}
      >
        {!editing && (
          <label>
            Đơn hàng
            <select
              required
              value={orderId}
              onChange={(event) => setOrderId(event.target.value)}
            >
              <option value="">Chọn đơn</option>
              {orders
                .filter((order) => order.status !== "cancel")
                .map((order) => (
                  <option
                    key={order.id}
                    value={order.id}
                  >
                    {order.code} · {order.fullName}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label>
          Điều khoản
          <textarea
            required
            minLength={10}
            maxLength={10000}
            value={terms}
            onChange={(event) => setTerms(event.target.value)}
          />
        </label>
        <button disabled={busy}>Lưu dự thảo</button>
        {editing && (
          <>
            <button
              type="button"
              disabled={busy || terms.trim().length < 10}
              onClick={(event) => void save(event, true)}
            >
              Chốt hợp đồng
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing("");
                setTerms("");
              }}
            >
              Hủy sửa
            </button>
          </>
        )}
      </form>
      {message && <p role="status">{message}</p>}
      {items.map((item) => (
        <article
          key={item.id}
          className="business-row"
        >
          <strong>
            {item.code} · {item.customerName}
          </strong>
          <p>{item.status === "final" ? "Đã chốt" : "Dự thảo"}</p>
          <a href={"/api/v1/admin/operations/contracts/" + item.id + "/pdf"}>
            Tải PDF
          </a>
          {item.status === "draft" && (
            <button
              type="button"
              onClick={() => {
                setEditing(item.id);
                setTerms(item.terms);
              }}
            >
              Sửa điều khoản
            </button>
          )}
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
        disabled={page * 30 >= total}
        onClick={() => setPage(page + 1)}
      >
        Trang sau
      </button>
    </section>
  );
}
