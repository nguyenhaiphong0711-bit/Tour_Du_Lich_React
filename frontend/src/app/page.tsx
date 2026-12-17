import Link from "next/link";
import { serverApi } from "@/lib/api-server";
import { TourGrid } from "@/components/tours";

export const dynamic = "force-dynamic";

export default async function Home() {
  const result = await serverApi("/");
  const data = result.data || {};
  return <>
    <section className="hero"><span className="eyebrow">Đi để khám phá</span><h1>Mỗi hành trình, một câu chuyện mới.</h1>
      <p>Chọn điểm đến yêu thích và bắt đầu chuyến đi của bạn.</p><Link className="button" href="/search">Tìm chuyến đi</Link></section>
    <h2>Khám phá các tour</h2><TourGrid tours={data.tourListSection2 || []} />
    {data.categorySections?.map(section => <section key={section.category.id}>
      <div className="row between"><h2>{section.category.name}</h2><Link href={`/category/${section.category.slug}`}>Xem tất cả →</Link></div>
      <TourGrid tours={section.tours} /></section>)}
  </>;
}
