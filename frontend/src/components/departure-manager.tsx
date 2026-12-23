"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import type { Departure } from "@/types/api";

type Tour = { id: string; name: string };
type Row = Departure & { tourId: string };
type Data = { tours: Tour[]; departures: Row[] };
const fields = [
  ["priceNewAdult", "Giá người lớn"],
  ["priceNewChildren", "Giá trẻ em"],
  ["priceNewBaby", "Giá em bé"],
  ["stockAdult", "Chỗ người lớn còn"],
  ["stockChildren", "Chỗ trẻ em còn"],
  ["stockBaby", "Chỗ em bé còn"]
] as const;

export default function DepartureManager({ initial }: { initial: Data }) {
  const [data, setData] = useState(initial);
  const [editing, setEditing] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tourId, setTourId] = useState("");
  const [day, setDay] = useState("");
  const [status, setStatus] = useState("active");
  const [numbers, setNumbers] = useState<Record<string, number>>({});
  const refresh = async () => {
    const result = await api<Data>("/admin/departure/list");
    if (result.data) setData(result.data);
  };
  const reset = () => {
    setEditing("");
    setTourId("");
    setDay("");
    setNumbers({});
    setStatus("active");
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      await api(
        "/admin/departure/" + (editing ? "edit/" + editing : "create"),
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify({
            tourId,
            departureDate: day,
            status,
            ...Object.fromEntries(
              fields.map(([key]) => [key, numbers[key] || 0])
            )
          })
        }
      );
      await refresh();
      setNotice("Đã lưu lịch khởi hành.");
      reset();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không lưu được lịch.");
    }
  };
  return (
    <div className="phone-order-form">
      <form
        className="panel workflow-panel"
        onSubmit={submit}
      >
        <h2>{editing ? "Sửa lịch" : "Thêm lịch khởi hành"}</h2>
        <div className="phone-order-grid">
          <label>
            Tour
            <select
              aria-label="Tour"
              required
              disabled={!!editing}
              value={tourId}
              onChange={(event) => setTourId(event.target.value)}
            >
              <option value="">Chọn tour</option>
              {data.tours.map((tour) => (
                <option
                  key={tour.id}
                  value={tour.id}
                >
                  {tour.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ngày khởi hành
            <input
              type="date"
              required
              disabled={!!editing}
              value={day}
              onChange={(event) => setDay(event.target.value)}
            />
          </label>
          {fields.map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                required
                min={0}
                step={1}
                value={numbers[key] ?? 0}
                onChange={(event) =>
                  setNumbers((previous) => ({
                    ...previous,
                    [key]: Number(event.target.value)
                  }))
                }
              />
            </label>
          ))}
          <label>
            Trạng thái
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="active">Mở bán</option>
              <option value="inactive">Tạm dừng</option>
            </select>
          </label>
        </div>
        <p>
          Nhập số chỗ còn có thể bán. Tour có đơn theo lịch cũ cần xử lý trước
          khi chuyển lịch.
        </p>
        <button
          className="btn btn-primary"
          type="submit"
        >
          Lưu lịch
        </button>
        {editing && (
          <button
            type="button"
            onClick={reset}
          >
            Hủy sửa
          </button>
        )}
        {error && (
          <p
            role="alert"
            className="error"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="success"
          >
            {notice}
          </p>
        )}
      </form>
      <section className="panel workflow-panel">
        <h2>Danh sách lịch</h2>
        {data.departures.map((row) => (
          <div
            className="row between"
            key={row.id}
          >
            <span>
              {data.tours.find((tour) => tour.id === row.tourId)?.name} ·{" "}
              {new Date(row.departureDate).toLocaleDateString("vi-VN", {
                timeZone: "UTC"
              })}{" "}
              · {row.status === "active" ? "Mở bán" : "Tạm dừng"}
            </span>
            <button
              type="button"
              onClick={() => {
                setEditing(row.id);
                setTourId(row.tourId);
                setDay(row.departureDate.slice(0, 10));
                setStatus(row.status || "active");
                setNumbers(
                  Object.fromEntries(fields.map(([key]) => [key, row[key]]))
                );
                setNotice("");
              }}
            >
              Sửa
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
