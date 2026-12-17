import TourSearch from "@/components/tour-search";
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
    <TourSearch cities={data.cityList} /><h2>Khám phá các tour</h2><TourGrid tours={data.tourListSection2 || []} />
    {data.categorySections?.map(section => <section key={section.category.id}>
      <div className="row between"><h2>{section.category.name}</h2><Link href={`/category/${section.category.slug}`}>Xem tất cả →</Link></div>
      <TourGrid tours={section.tours} /></section>)}
    <section><h2>Tin tức mới</h2><div className="grid">{[
      ["blog-1.jpg", "Homestay “cổ tích” giữa Đà Lạt mộng mơ"],
      ["blog-2.jpg", "Top 5 điểm check in độc đáo tại Singapore"],
      ["blog-4.jpg", "Đặc sản không thể bỏ qua khi đến với Đà Nẵng - Hội An"],
      ["blog-3.jpg", "Đảo Phú Quý Bình Thuận - Hot trend năm 2024"],
      ["blog-5.jpg", "Trekking cắm trại tại Đà Lạt - Cảm nhận Đà Lạt qua từng bước chân"]
    ].map(([image, title]) => <article className="card" key={image}><img src={`/images/${image}`} alt={title} loading="lazy" /><div className="card-body"><time dateTime="2025-04-24" className="muted">24/04/2025</time><h3>{title}</h3></div></article>)}</div></section>
  </>;
}
