"use client";
import Link from "next/link";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, Navigation, Pagination } from "swiper/modules";
import type { BannerSlide } from "@/types/api";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";

export default function HomeBanners({ banners }: { banners: BannerSlide[] }) {
  const horizontal = banners.filter((item) => item.placement === "horizontal");
  const vertical = banners.filter((item) => item.placement === "vertical");
  if (!banners.length) {
    return null;
  }
  const slide = (item: BannerSlide) => (
    <Link
      className="home-banner-link"
      href={item.href}
    >
      <img
        src={item.image}
        alt={item.title}
      />
      <span>{item.title}</span>
    </Link>
  );
  return (
    <section
      className="home-banners"
      aria-label="Banner quảng cáo"
    >
      <div
        className={`container home-banner-layout${vertical.length ? "" : " no-vertical"}`}
      >
        {!!vertical.length && (
          <div className="home-banner-vertical">
            <Swiper
              modules={[Autoplay, Pagination]}
              direction="vertical"
              slidesPerView={Math.min(2, vertical.length)}
              spaceBetween={10}
              autoplay={
                vertical.length > 2
                  ? { delay: 4000, disableOnInteraction: false }
                  : false
              }
              pagination={vertical.length > 2 ? { clickable: true } : false}
              loop={vertical.length > 2}
            >
              {vertical.map((item) => (
                <SwiperSlide key={item.id}>{slide(item)}</SwiperSlide>
              ))}
            </Swiper>
          </div>
        )}
        {!!horizontal.length && (
          <div className="home-banner-horizontal">
            <Swiper
              modules={[Autoplay, Navigation, Pagination]}
              slidesPerView={1}
              autoplay={
                horizontal.length > 1
                  ? { delay: 5000, disableOnInteraction: false }
                  : false
              }
              navigation={horizontal.length > 1}
              pagination={horizontal.length > 1 ? { clickable: true } : false}
              loop={horizontal.length > 1}
            >
              {horizontal.map((item) => (
                <SwiperSlide key={item.id}>{slide(item)}</SwiperSlide>
              ))}
            </Swiper>
          </div>
        )}
      </div>
    </section>
  );
}
