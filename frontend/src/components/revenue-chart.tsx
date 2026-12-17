"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

export default function RevenueChart() {
  const [values, setValues] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const now = new Date();
  const load = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [year, month] = String(form.get("month")).split("-").map(Number);
    const previous = new Date(year, month - 2, 1);
    const days = new Date(year, month, 0).getDate();
    setBusy(true);
    setError("");
    try {
      const result = await api("/admin/dashboard/revenue-chart", { method: "POST", body: JSON.stringify({ currentMonth: month, currentYear: year, prevMonth: previous.getMonth() + 1, prevYear: previous.getFullYear(), arrayDay: Array.from({ length: days }, (_, index) => index + 1) }) }) as unknown as { dataCurrentMonth: number[] };
      setValues(result.dataCurrentMonth);
    } catch(error) {
      setError(error instanceof Error ? error.message : "Không tải được doanh thu.");
    } finally {
      setBusy(false);
    }
  };
  const max = Math.max(1, ...values);
  return <section className="panel"><h2>Doanh thu theo ngày thanh toán</h2><form className="row" onSubmit={load}><label>Tháng<input name="month" type="month" defaultValue={`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`} required /></label><button disabled={busy}>Xem doanh thu</button></form>
    {error && <p role="alert" className="error">{error}</p>}
    {values.length > 0 && <div role="img" aria-label="Biểu đồ doanh thu từng ngày" style={{ height: 180, display: "flex", alignItems: "end", gap: 3, marginTop: 30 }}>{values.map((value, index) => <div title={`Ngày ${index + 1}: ${value.toLocaleString("vi-VN")} đ`} key={index} style={{ flex: 1, minWidth: 3, height: `${Math.max(1, value / max * 100)}%`, background: "var(--accent)" }} />)}</div>}
    {values.length > 0 && <details><summary>Xem số liệu</summary><table><thead><tr><th>Ngày</th><th>Doanh thu</th></tr></thead><tbody>{values.map((value, index) => <tr key={index}><td>{index + 1}</td><td>{value.toLocaleString("vi-VN")} đ</td></tr>)}</tbody></table></details>}
  </section>;
}
