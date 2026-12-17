import { serverApi } from "@/lib/api-server";
import { TourGrid } from "@/components/tours";
import TourSearch from "@/components/tour-search";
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
  return <><h1>Tìm hành trình của bạn</h1><TourSearch cities={data.cityList} query={query} /><TourGrid tours={data.tourList || []} /></>;
}
