"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { money } from "./tours";

type Revenue = { dataCurrentMonth: number[]; dataPrevMonth: number[] };
export default function RevenueChart() {
  const [values, setValues] = useState<Revenue>({ dataCurrentMonth: [], dataPrevMonth: [] });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [selectedMonth, setSelectedMonth] = useState(month);
  useEffect(() => {
    const controller = new AbortController();
    const [year, monthNumber] = selectedMonth.split("-").map(Number);
    const previous = new Date(year, monthNumber - 2, 1);
    const days = new Date(year, monthNumber, 0).getDate();
    setBusy(true);
    setError("");
    void api("/admin/dashboard/revenue-chart", { method: "POST", signal: controller.signal, body: JSON.stringify({ currentMonth: monthNumber, currentYear: year, prevMonth: previous.getMonth() + 1, prevYear: previous.getFullYear(), arrayDay: Array.from({ length: days }, (_, index) => index + 1) }) }).then(result => {
      if(!controller.signal.aborted) {
        const revenue = result as unknown as Revenue;
        setValues({ dataCurrentMonth: revenue.dataCurrentMonth || [], dataPrevMonth: revenue.dataPrevMonth || [] });
      }
    }).catch(error => {
      if(!controller.signal.aborted) {
        setError(error instanceof Error ? error.message : "Không tải được doanh thu.");
      }
    }).finally(() => {
      if(!controller.signal.aborted) {
        setBusy(false);
      }
    });
    return () => controller.abort();
  }, [selectedMonth]);
  const load = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSelectedMonth(month);
  };
  const max = Math.max(1, ...values.dataCurrentMonth, ...values.dataPrevMonth);
  return <section className="panel"><h2>Doanh thu theo ngày thanh toán</h2><form className="row" onSubmit={load}><label>Tháng<input name="month" type="month" value={month} onChange={event => setMonth(event.target.value)} required /></label><button disabled={busy}>Xem doanh thu</button></form>
    {busy && <p role="status">Đang tải doanh thu…</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {!busy && !error && values.dataCurrentMonth.length > 0 && <><p className="chart-legend"><span>● Tháng được chọn</span><span>● Tháng trước</span></p><div role="img" aria-label={`Biểu đồ doanh thu ${selectedMonth} so với tháng trước`} className="revenue-bars">{values.dataCurrentMonth.map((value, index) => <div className="revenue-day" key={index}>{[value, values.dataPrevMonth[index] || 0].map((amount, series) => <div title={`Ngày ${index + 1} · ${series === 0 ? "Tháng chọn" : "Tháng trước"}: ${money(amount)}`} key={series} style={{ height: `${Math.max(1, amount / max * 100)}%`, background: series === 0 ? "var(--accent)" : "#adc8e5" }} />)}</div>)}</div>
    <details><summary>Xem số liệu</summary><div className="table-wrap"><table><thead><tr><th>Ngày</th><th>Tháng được chọn</th><th>Tháng trước</th></tr></thead><tbody>{values.dataCurrentMonth.map((value, index) => <tr key={index}><td>{index + 1}</td><td>{money(value)}</td><td>{money(values.dataPrevMonth[index] || 0)}</td></tr>)}</tbody></table></div></details></>}
  </section>;
}
