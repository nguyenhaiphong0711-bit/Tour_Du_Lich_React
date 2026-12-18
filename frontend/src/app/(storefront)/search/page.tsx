import CatalogLayout from "@/components/catalog-layout";
import { serverApi } from "@/lib/api-server";
import TourResults from "@/components/tour-results";
import TourSearch from "@/components/tour-search";
import { redirect } from "next/navigation";

export default async function Search({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") {
      query.set(key, value);
    }
  }
  const result = await serverApi(`/search?${query}`);
  if (result.redirect) {
    redirect(result.redirect);
  }
  const data = result.data || {};
  return (
    <main>
      <CatalogLayout
        filter={
          <TourSearch
            cities={data.cityList}
            query={query}
          />
        }
      >
        <div className="inner-info">
          <h2 className="inner-title">
            {data.pageTitle || "Tìm hành trình của bạn"}
          </h2>
        </div>
        <TourResults tours={data.tourList || []} />
      </CatalogLayout>
    </main>
  );
}
