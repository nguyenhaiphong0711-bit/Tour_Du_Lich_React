"use client";
import Link from "next/link";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, Navigation, Pagination } from "swiper/modules";
import type { BannerSlide } from "@/types/api";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";

function BannerImage({ item }: { item: BannerSlide }) {
  return (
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
}

export function HomeBannerRail({ banners }: { banners: BannerSlide[] }) {
  const vertical = banners.filter((item) => item.placement === "vertical");
  if (!vertical.length) {
    return null;
  }
  return (
    <aside
      className="home-banner-rail"
      aria-label="Banner dọc"
    >
      <Swiper
        modules={[Autoplay, Pagination]}
        direction="vertical"
        slidesPerView={Math.min(3, vertical.length)}
        spaceBetween={12}
        breakpoints={{
          0: { direction: "horizontal", slidesPerView: 1.5 },
          768: {
            direction: "vertical",
            slidesPerView: Math.min(3, vertical.length)
          }
        }}
        autoplay={
          vertical.length > 3
            ? { delay: 4000, disableOnInteraction: false }
            : false
        }
        pagination={vertical.length > 3 ? { clickable: true } : false}
        loop={false}
        rewind={vertical.length > 3}
      >
        {vertical.map((item) => (
          <SwiperSlide key={item.id}>
            <BannerImage item={item} />
          </SwiperSlide>
        ))}
      </Swiper>
    </aside>
  );
}

export function HomeBannerHorizontal({ banners }: { banners: BannerSlide[] }) {
  const horizontal = banners.filter((item) => item.placement === "horizontal");
  if (!horizontal.length) {
    return null;
  }
  return (
    <section
      className="home-banner-horizontal"
      aria-label="Banner quảng cáo"
    >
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
          <SwiperSlide key={item.id}>
            <BannerImage item={item} />
          </SwiperSlide>
        ))}
      </Swiper>
    </section>
  );
}
