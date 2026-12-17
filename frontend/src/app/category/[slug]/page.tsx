import { redirect } from "next/navigation";
import { serverApi } from "@/lib/api-server";
import { TourGrid } from "@/components/tours";

export default async function Category({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await serverApi(`/category/${encodeURIComponent(slug)}`);
  if(result.redirect) {
    redirect(result.redirect);
  }
  return <><h1>{result.data?.pageTitle}</h1><TourGrid tours={result.data?.tourList || []} /></>;
}
