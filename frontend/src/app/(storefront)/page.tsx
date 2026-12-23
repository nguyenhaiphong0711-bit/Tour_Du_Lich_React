import Link from "next/link";
import { serverApi } from "@/lib/api-server";
import { TourGrid } from "@/components/tours";
import HomeSearch from "@/components/home-search";
import HomeBanners from "@/components/home-banners";
export const dynamic = "force-dynamic";
export default async function Home() {
  const data = (await serverApi("/")).data || {};
  return (
    <main>
      <HomeBanners banners={data.banners || []} />
      <section className="section-1">
        <div className="container">
          <div className="inner-wrap">
            <h1 className="inner-title">
              Một hành trình mới đang chờ bạn
              <br />
              Đi nơi đâu bạn muốn
            </h1>
            <p className="inner-desc">
              Chọn điểm đến, tìm lịch khởi hành và lên kế hoạch cho chuyến đi
              theo cách của bạn.
            </p>
            <HomeSearch tours={data.tourListSection2 || []} />
          </div>
        </div>
      </section>
      {!!data.tourListSection2?.length && (
        <section className="section-2">
          <div className="container">
            <div className="inner-wrap">
              <div className="inner-info">
                <h2 className="inner-title">Khám phá các tour</h2>
                <div className="inner-desc">
                  Các hành trình được cập nhật từ danh sách tour của chúng tôi.
                </div>
                <Link
                  className="button-outline"
                  href="/search"
                >
                  Khám phá chuyến đi
                </Link>
              </div>
              <div className="inner-list">
                <div className="restored-tour-carousel">
                  <TourGrid tours={data.tourListSection2} />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
      {data.categorySections?.map((section) => (
        <section
          className="section-4"
          key={section.category.id}
        >
          <div className="container">
            <h2 className="box-title">{section.category.name}</h2>
            <div className="inner-wrap">
              <TourGrid tours={section.tours} />
            </div>
            <div className="inner-button">
              <Link
                className="button-outline"
                href={`/category/${section.category.slug}`}
              >
                Xem tất cả
              </Link>
            </div>
          </div>
        </section>
      ))}
      <section className="section-8">
        <div className="container">
          <h2 className="box-title">Tin Tức Mới</h2>
          <div className="inner-wrap">
            {[
              ["blog-1.jpg", "Homestay “cổ tích” giữa Đà Lạt mộng mơ"],
              ["blog-2.jpg", "Top 5 điểm check in độc đáo tại Singapore"],
              [
                "blog-4.jpg",
                "Đặc sản không thể bỏ qua khi đến với Đà Nẵng - Hội An"
              ],
              ["blog-3.jpg", "Đảo Phú Quý Bình Thuận - Hot trend năm 2024"],
              [
                "blog-5.jpg",
                "Trekking cắm trại tại Đà Lạt - Cảm nhận Đà Lạt qua từng bước chân"
              ]
            ].map(([image, title], index) => (
              <article
                className={index === 1 ? "blog-item-2" : "blog-item"}
                key={image}
              >
                <a href="#">
                  <div className="inner-image">
                    <img
                      src={`/assets/images/${image}`}
                      alt={title}
                    />
                  </div>
                  <div className="inner-content">
                    <div className="inner-date">24/04/2025</div>
                    <h3 className="inner-title">{title}</h3>
                    {index === 1 && (
                      <div className="inner-desc">
                        Nếu bạn nghĩ du lịch Singapore rất nhàm chán vì chỉ mãi
                        quanh quẩn trong những khối bê tông vô cảm thì bạn “chắc
                        chưa?”. Tuy đảo quốc Sư Tử không phải là một quốc gia
                        rộng lớn nhưng các địa điểm du lịch tại Singapore chưa
                        từng đánh mất sức hút đối với cộng đồng xê dịch.
                      </div>
                    )}
                  </div>
                </a>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
