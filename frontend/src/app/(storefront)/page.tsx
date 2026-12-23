import TourDiscovery from "@/components/tour-discovery";
import Link from "next/link";
import { serverApi } from "@/lib/api-server";
import { TourGrid } from "@/components/tours";
import HomeSearch from "@/components/home-search";
import {
  HomeBannerHorizontal,
  HomeBannerRail
} from "@/components/home-banners";
import HomeNews from "@/components/home-news";
export const dynamic = "force-dynamic";
export default async function Home() {
  const data = (await serverApi("/")).data || {};
  return (
    <main>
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
      <div className="container home-horizontal-banners">
        <HomeBannerHorizontal banners={data.banners || []} />
      </div>
      {(!!data.tourListSection2?.length || !!data.categorySections?.length) && (
        <div className="container tour-banner-layout">
          <HomeBannerRail banners={data.banners || []} />
          <div className="tour-content-main">
            {!!data.tourListSection2?.length && (
              <section className="section-2">
                <div className="container">
                  <div className="inner-wrap">
                    <div className="inner-info">
                      <h2 className="inner-title">Khám phá các tour</h2>
                      <div className="inner-desc">
                        Các hành trình được cập nhật từ danh sách tour của chúng
                        tôi.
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
          </div>
        </div>
      )}
      <HomeNews articles={data.articleList || []} />
      <div className="container">
        <TourDiscovery mode="recommend" />
      </div>
    </main>
  );
}
