import Breadcrumbs from "@/components/breadcrumbs";
import CatalogLayout from "@/components/catalog-layout";
import { redirect } from "next/navigation";
import { serverApi } from "@/lib/api-server";
import TourResults from "@/components/tour-results";
import TourSearch from "@/components/tour-search";

export default async function Category({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const result = await serverApi(`/category/${encodeURIComponent(slug)}`);
  if (result.redirect) {
    redirect(result.redirect);
  }
  const category = result.data?.categoryDetail;
  return (
    <main>
      <Breadcrumbs items={result.data?.breadcrumb} />
      <CatalogLayout filter={<TourSearch cities={result.data?.cityList} />}>
        <div className="inner-info">
          <h2 className="inner-title">{category?.name}</h2>
          {category?.description && (
            <div
              className="inner-desc html"
              dangerouslySetInnerHTML={{ __html: category.description }}
            />
          )}
        </div>
        <TourResults tours={result.data?.tourList || []} />
      </CatalogLayout>
    </main>
  );
}
