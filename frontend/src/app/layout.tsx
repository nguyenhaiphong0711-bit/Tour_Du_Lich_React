import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import { serverApi } from "@/lib/api-server";
import type { Entity } from "@/types/api";
import CategoryNavigation from "@/components/category-navigation";
import CartLink from "@/components/cart-link";
import Newsletter from "@/components/newsletter";

export async function generateMetadata(): Promise<Metadata> {
  const metadata: Metadata = { title: { default: "Tour Du Lịch", template: "%s | Tour Du Lịch" }, description: "Khám phá và đặt tour du lịch" };
  try {
    const result = await serverApi("/site");
    const site = result.data?.settingWebsiteInfo;
    if(site?.favicon) {
      metadata.icons = { icon: site.favicon };
    }
  } catch {
    // Vẫn dùng thông tin mặc định khi API tạm mất kết nối.
  }
  return metadata;
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  let site = { websiteName: "Tour Du Lịch", logo: "", phone: "", address: "", email: "", favicon: "" };
  let categories: Entity[] = [];
  try {
    const result = await serverApi("/site");
    categories = result.data?.categoryList || [];
    site = { ...site, ...result.data?.settingWebsiteInfo };
  } catch {
    // Trang đăng nhập và thông báo lỗi vẫn mở được khi API tạm mất kết nối.
  }
  return <html lang="vi"><body>
    <header className="header"><Link className="brand" href="/">{site.logo ? <img src={site.logo} alt={site.websiteName} style={{ maxWidth: 180, maxHeight: 60, objectFit: "contain" }} /> : site.websiteName}<span>Khám phá hành trình của bạn</span></Link>
      <nav aria-label="Điều hướng chính"><Link href="/">Trang chủ</Link>{!!categories.length && <details className="category-dropdown"><summary>Danh mục tour</summary><CategoryNavigation categories={categories} /></details>}<Link href="/search">Khám phá tour</Link><CartLink /><Link href="/#lien-he">Liên hệ</Link><Link href="/admin">Quản trị</Link></nav>
    </header>
    <main>{children}</main>
    <footer id="lien-he"><div className="row between"><div><strong>{site.websiteName}</strong><p>{site.address}</p><p>{site.phone && <a href={`tel:${site.phone}`}>Gọi {site.phone}</a>} {site.email && <a href={`mailto:${site.email}`}>{site.email}</a>}</p></div><Newsletter /></div><CategoryNavigation categories={categories} /><p>© {new Date().getFullYear()} {site.websiteName}</p></footer>
  </body></html>;
}
