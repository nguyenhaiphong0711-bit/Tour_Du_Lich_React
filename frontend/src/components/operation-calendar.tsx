"use client";
import { useState } from "react";

type Assignment = {
  id: string;
  tourId: string;
  partnerId: string;
  service: string;
  serviceDate: string;
  status: string;
};
type Named = { id: string; name: string };

export default function OperationCalendar({
  assignments,
  tours,
  partners
}: {
  assignments: Assignment[];
  tours: Named[];
  partners: Named[];
}) {
  const [month, setMonth] = useState(() =>
    new Date()
      .toLocaleDateString("sv-SE", {
        timeZone: "Asia/Ho_Chi_Minh"
      })
      .slice(0, 7)
  );
  const move = (amount: number) => {
    const [year, value] = month.split("-").map(Number);
    const date = new Date(Date.UTC(year, value - 1 + amount, 1));
    setMonth(date.toISOString().slice(0, 7));
  };
  const items = assignments
    .filter(
      (item) =>
        item.status !== "cancelled" && item.serviceDate.slice(0, 7) === month
    )
    .sort((a, b) => a.serviceDate.localeCompare(b.serviceDate));
  const days = [...new Set(items.map((item) => item.serviceDate.slice(0, 10)))];

  return (
    <section className="panel workflow-panel">
      <h2>Lịch điều hành theo ngày</h2>
      <button
        type="button"
        onClick={() => move(-1)}
      >
        Tháng trước
      </button>
      <input
        type="month"
        value={month}
        onChange={(event) => {
          if (event.target.value) setMonth(event.target.value);
        }}
        aria-label="Tháng điều hành"
      />
      <button
        type="button"
        onClick={() => move(1)}
      >
        Tháng sau
      </button>
      {!days.length && <p>Chưa có phân công trong tháng.</p>}
      {days.map((day) => (
        <section key={day}>
          <h3>{day.split("-").reverse().join("/")}</h3>
          {items
            .filter((item) => item.serviceDate.startsWith(day))
            .map((item) => {
              const overlap = items.some(
                (other) =>
                  other.id !== item.id &&
                  other.partnerId === item.partnerId &&
                  other.serviceDate.slice(0, 10) === day
              );
              return (
                <article
                  className="business-row"
                  key={item.id}
                >
                  <strong>
                    {tours.find((tour) => tour.id === item.tourId)?.name ||
                      "Tour"}
                  </strong>
                  <p>
                    {
                      partners.find((partner) => partner.id === item.partnerId)
                        ?.name
                    }{" "}
                    · {item.service}
                  </p>
                  <p>
                    {item.status === "confirmed"
                      ? "Đã xác nhận"
                      : "Chờ xác nhận"}
                  </p>
                  {overlap && (
                    <p role="status">
                      Đối tác có nhiều phân công cùng ngày, cần kiểm tra.
                    </p>
                  )}
                </article>
              );
            })}
        </section>
      ))}
    </section>
  );
}
