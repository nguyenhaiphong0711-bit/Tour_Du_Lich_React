import Link from "next/link";
import type { Tour } from "@/types/api";

export const money = (value: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(value || 0);

export function TourGrid({ tours }: { tours: Tour[] }) {
  if(!tours.length) {
    return <div className="panel muted">Chưa có tour trong danh sách này.</div>;
  }
  return <div className="grid">{tours.map(tour => <Link className="card" href={`/tour/${tour.slug}`} key={tour.id}>
    {tour.avatar && <img src={tour.avatar} alt={tour.name} />}
    <div className="card-body"><p className="muted">{tour.time || "Khám phá hành trình"}</p><h3>{tour.name}</h3>
      <p className="muted">Khởi hành: {tour.departureDateFormat || "Đang cập nhật"}</p>
      <p className="price">{money(tour.priceNewAdult)}</p><span>Xem hành trình →</span></div>
  </Link>)}</div>;
}
