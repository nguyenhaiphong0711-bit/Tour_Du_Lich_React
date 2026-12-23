"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type Named = { id: string; name: string };
type Payable = {
  id: string;
  partnerId: string;
  tourId: string;
  reference: string;
  amount: number;
  paid: number;
  dueAt: string;
};
type Result = { items: Payable[]; total: number };
const money = (value: number) => value.toLocaleString("vi-VN") + " ₫";
const blank = () => ({
  partnerId: "",
  tourId: "",
  reference: "",
  amount: 0,
  dueAt: ""
});

export default function PartnerPayables({
  partners,
  tours
}: {
  partners: Named[];
  tours: Named[];
}) {
  const [form, setForm] = useState(blank);
  const [items, setItems] = useState<Payable[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState("");
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await api<Result>("/admin/business/payables?page=" + page);
    setItems(result.data?.items || []);
    setTotal(result.data?.total || 0);
  }, [page]);
  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [load]);

  const save = async (event: FormEvent, payment = false) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await api(
        "/admin/business/payables" +
          (payment ? "/" + selected + "/payments" : ""),
        {
          method: "POST",
          body: JSON.stringify(payment ? { reference, amount } : form)
        }
      );
      if (payment) {
        setSelected("");
        setReference("");
        setAmount(0);
      } else setForm(blank());
      setMessage("Đã ghi nhận.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel workflow-panel">
      <h2>Công nợ đối tác</h2>
      <form
        className="business-form"
        onSubmit={(event) => void save(event)}
      >
        <label>
          Đối tác
          <select
            required
            value={form.partnerId}
            onChange={(event) =>
              setForm({ ...form, partnerId: event.target.value })
            }
          >
            <option value="">Chọn đối tác</option>
            {partners.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tour
          <select
            required
            value={form.tourId}
            onChange={(event) =>
              setForm({ ...form, tourId: event.target.value })
            }
          >
            <option value="">Chọn tour</option>
            {tours.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mã chứng từ
          <input
            required
            minLength={3}
            maxLength={100}
            value={form.reference}
            onChange={(event) =>
              setForm({ ...form, reference: event.target.value })
            }
          />
        </label>
        <label>
          Số tiền phải trả
          <input
            required
            type="number"
            min={1}
            step={1}
            value={form.amount}
            onChange={(event) =>
              setForm({ ...form, amount: Number(event.target.value) })
            }
          />
        </label>
        <label>
          Hạn trả
          <input
            required
            type="date"
            value={form.dueAt}
            onChange={(event) =>
              setForm({ ...form, dueAt: event.target.value })
            }
          />
        </label>
        <button disabled={busy}>Tạo công nợ</button>
      </form>
      {message && <p role="status">{message}</p>}
      {items.map((item) => (
        <article
          className="business-row"
          key={item.id}
        >
          <strong>
            {item.reference} ·{" "}
            {partners.find((p) => p.id === item.partnerId)?.name}
          </strong>
          <p>
            {tours.find((t) => t.id === item.tourId)?.name} · Hạn{" "}
            {item.dueAt.slice(0, 10)}
          </p>
          <p>
            Đã trả {money(item.paid)} · Còn {money(item.amount - item.paid)}
          </p>
          {item.paid < item.amount && (
            <button
              type="button"
              onClick={() => {
                setSelected(item.id);
                setReference("");
                setAmount(item.amount - item.paid);
              }}
            >
              Ghi khoản chi
            </button>
          )}
        </article>
      ))}
      {selected && (
        <form
          className="business-form"
          onSubmit={(event) => void save(event, true)}
        >
          <label>
            Mã chứng từ chi
            <input
              required
              minLength={3}
              maxLength={100}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </label>
          <label>
            Số tiền chi
            <input
              required
              type="number"
              min={1}
              step={1}
              value={amount}
              onChange={(event) => setAmount(Number(event.target.value))}
            />
          </label>
          <button disabled={busy}>Xác nhận đã chi</button>
          <button
            type="button"
            onClick={() => setSelected("")}
          >
            Hủy
          </button>
        </form>
      )}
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
