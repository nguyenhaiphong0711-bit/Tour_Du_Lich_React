import { serverApi } from "@/lib/api-server";
import { TourGrid } from "@/components/tours";
import { redirect } from "next/navigation";

export default async function Search({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for(const [key, value] of Object.entries(params)) {
    if(typeof value === "string") {
      query.set(key, value);
    }
  }
  const result = await serverApi(`/search?${query}`);
  if(result.redirect) {
    redirect(result.redirect);
  }
  const data = result.data || {};
  return <><h1>Tìm hành trình của bạn</h1><form className="panel form-grid" action="/search">
    <label>Điểm đến<input name="locationTo" defaultValue={query.get("locationTo") || ""} placeholder="Bạn muốn đi đâu?" /></label>
    <label>Điểm khởi hành<select name="locationFrom" defaultValue={query.get("locationFrom") || ""}><option value="">Tất cả</option>{data.cityList?.map(city => <option key={city.id} value={city.id}>{city.name}</option>)}</select></label>
    <label>Ngày khởi hành<input type="date" name="departureDate" defaultValue={query.get("departureDate") || ""} /></label>
    <label>Khoảng giá<select name="price" defaultValue={query.get("price") || ""}><option value="">Tất cả</option><option value="0-5000000">Dưới 5 triệu</option><option value="5000000-10000000">5–10 triệu</option><option value="10000000-1000000000">Trên 10 triệu</option></select></label>
    <button type="submit">Tìm tour</button>
  </form><TourGrid tours={data.tourList || []} /></>;
}
