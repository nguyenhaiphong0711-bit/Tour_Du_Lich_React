"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { money } from "./tours";

type Revenue = { dataCurrentMonth: number[]; dataPrevMonth: number[] };
export default function RevenueChart() {
  const [values, setValues] = useState<Revenue>({
    dataCurrentMonth: [],
    dataPrevMonth: []
  });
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
    void api("/admin/dashboard/revenue-chart", {
      method: "POST",
      signal: controller.signal,
      body: JSON.stringify({
        currentMonth: monthNumber,
        currentYear: year,
        prevMonth: previous.getMonth() + 1,
        prevYear: previous.getFullYear(),
        arrayDay: Array.from({ length: days }, (_, index) => index + 1)
      })
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          const revenue = result as unknown as Revenue;
          setValues({
            dataCurrentMonth: revenue.dataCurrentMonth || [],
            dataPrevMonth: revenue.dataPrevMonth || []
          });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setError(
            error instanceof Error ? error.message : "Không tải được doanh thu."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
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
  return (
    <section className="panel section-2 revenue-panel">
      <div className="panel-heading inner-head">
        <div>
          <h2 className="inner-title">Doanh thu theo ngày</h2>
          <p className="panel-description">
            So sánh tháng đã chọn với tháng liền trước.
          </p>
        </div>
        <label className="month-control">
          <span className="sr-only">Tháng thống kê</span>
          <input
            aria-label="Tháng thống kê"
            type="month"
            value={month}
            onChange={(event) => {
              setMonth(event.target.value);
              if (event.target.value) {
                setSelectedMonth(event.target.value);
              }
            }}
            required
          />
        </label>
      </div>
      <div className="chart-legend">
        <span>
          <i className="legend-dot current" />
          Tháng được chọn
        </span>
        <span>
          <i className="legend-dot previous" />
          Tháng trước
        </span>
      </div>
      {busy && (
        <p
          role="status"
          className="chart-message"
        >
          Đang tải doanh thu…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="error"
        >
          {error}
        </p>
      )}
      {!busy && !error && values.dataCurrentMonth.length > 0 && (
        <div className="inner-chart">
          <svg
            role="img"
            aria-label={`Biểu đồ doanh thu ${selectedMonth} so với tháng trước`}
            viewBox="0 0 680 265"
            width="100%"
            height="265"
            preserveAspectRatio="none"
          >
            {[0, 1, 2, 3, 4].map((index) => (
              <g key={index}>
                <line
                  x1="58"
                  x2="668"
                  y1={15 + index * 52}
                  y2={15 + index * 52}
                  stroke="#f0f2f5"
                />
                <text
                  x="50"
                  y={19 + index * 52}
                  textAnchor="end"
                  fontSize="10"
                  fill="#98a2b3"
                >
                  {Number(max * (1 - index / 4)).toLocaleString("vi-VN")}
                </text>
              </g>
            ))}
            {[values.dataPrevMonth, values.dataCurrentMonth].map(
              (series, index) => (
                <polyline
                  key={index}
                  points={series
                    .map(
                      (amount, day) =>
                        `${58 + (day / Math.max(1, series.length - 1)) * 610},${223 - (amount / max) * 208}`
                    )
                    .join(" ")}
                  fill="none"
                  stroke={index === 0 ? "#cbd5e1" : "#6366f1"}
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
              )
            )}
            {values.dataCurrentMonth.map(
              (_, index) =>
                index % 3 === 0 && (
                  <text
                    key={index}
                    x={
                      58 +
                      (index /
                        Math.max(1, values.dataCurrentMonth.length - 1)) *
                        610
                    }
                    y="250"
                    textAnchor="middle"
                    fontSize="10"
                    fill="#98a2b3"
                  >
                    {index + 1}
                  </text>
                )
            )}
          </svg>
        </div>
      )}
    </section>
  );
}
