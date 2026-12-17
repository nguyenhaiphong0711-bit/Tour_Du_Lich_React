import Breadcrumbs from "@/components/breadcrumbs";
import { redirect } from "next/navigation";
import { serverApi } from "@/lib/api-server";
import { TourGrid } from "@/components/tours";

export default async function Category({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await serverApi(`/category/${encodeURIComponent(slug)}`);
  if(result.redirect) {
    redirect(result.redirect);
  }
  const category = result.data?.categoryDetail;
  return <><Breadcrumbs items={result.data?.breadcrumb} /><h1>{category?.name || result.data?.pageTitle}</h1>{category?.avatar && <img className="cover" src={category.avatar} alt={category.name} />}{category?.description && <div className="panel html" dangerouslySetInnerHTML={{ __html: category.description }} />}<TourGrid tours={result.data?.tourList || []} /></>;
}
