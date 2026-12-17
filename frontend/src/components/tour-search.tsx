import Link from "next/link";
import type { Entity } from "@/types/api";

export default function TourSearch({ cities = [], query = new URLSearchParams() }: { cities?: Entity[]; query?: URLSearchParams }) {
  return <form className="panel form-grid" action="/search">
    <label>Điểm đến<input name="locationTo" list="tour-destinations" defaultValue={query.get("locationTo") || ""} placeholder="Bạn muốn đi đâu?" /></label>
    <datalist id="tour-destinations">{cities.map(city => <option key={city.id} value={city.name} />)}</datalist>
    <label>Điểm khởi hành<select name="locationFrom" defaultValue={query.get("locationFrom") || ""}><option value="">Tất cả</option>{cities.map(city => <option key={city.id} value={city.id}>{city.name}</option>)}</select></label>
    <label>Ngày khởi hành<input type="date" name="departureDate" defaultValue={query.get("departureDate") || ""} /></label>
    <label>Khoảng giá<select name="price" defaultValue={query.get("price") || ""}>
      <option value="">Tất cả</option><option value="0-999999">Dưới 1 triệu</option><option value="1000000-3000000">1–3 triệu</option><option value="3000000-6000000">3–6 triệu</option><option value="6000000-10000000">6–10 triệu</option><option value="10000000-1000000000">Trên 10 triệu</option>
    </select></label>
    <fieldset className="full passenger-filter"><legend>Số lượng hành khách</legend><div className="form-grid">
      {[["stockAdult", "Người lớn"], ["stockChildren", "Trẻ em"], ["stockBaby", "Em bé"]].map(([name, label]) => <label key={name}>{label}<input name={name} type="number" min="0" step="1" defaultValue={query.get(name) || "0"} /></label>)}
    </div></fieldset>
    <div className="row full"><button type="submit">Tìm tour</button><Link href="/search">Xóa bộ lọc</Link></div>
  </form>;
}
