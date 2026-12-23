import type { ReactNode } from "react";
import Link from "next/link";
import { serverApi } from "@/lib/api-server";
import type { BannerSlide } from "@/types/api";

function NewsRail({
  banners,
  side
}: {
  banners: BannerSlide[];
  side: "left" | "right";
}) {
  if (!banners.length) {
    return null;
  }
  return (
    <aside
      className={`news-ad-rail news-ad-${side}`}
      aria-label={side === "left" ? "Quảng cáo bên trái" : "Quảng cáo bên phải"}
    >
      <span className="news-ad-label">Quảng cáo</span>
      <div className="news-ad-stack">
        {banners.map((item) => (
          <Link
            className="news-ad-link"
            href={item.href}
            key={item.id}
          >
            <img
              src={item.image}
              alt=""
            />
            <span>{item.title}</span>
          </Link>
        ))}
      </div>
    </aside>
  );
}

export default async function NewsLayout({
  children
}: {
  children: ReactNode;
}) {
  let banners: BannerSlide[] = [];
  try {
    banners = (await serverApi("/news-banners")).data?.banners || [];
  } catch {
    // Trang tin vẫn hiển thị khi quảng cáo chưa tải được.
  }
  const left = banners.filter((item) => item.placement === "news-left");
  const right = banners.filter((item) => item.placement === "news-right");
  return (
    <div className="news-layout">
      <NewsRail
        banners={left}
        side="left"
      />
      <div className="news-layout-content">{children}</div>
      <NewsRail
        banners={right}
        side="right"
      />
    </div>
  );
}
