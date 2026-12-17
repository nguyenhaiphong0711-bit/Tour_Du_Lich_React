import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import { serverApi } from "@/lib/api-server";
import Newsletter from "@/components/newsletter";

export const metadata: Metadata = { title: { default: "Tour Du Lịch", template: "%s | Tour Du Lịch" }, description: "Khám phá và đặt tour du lịch" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  let site = { websiteName: "Tour Du Lịch", logo: "", phone: "", address: "" };
  try {
    const result = await serverApi("/site");
    site = { ...site, ...result.data?.settingWebsiteInfo };
  } catch {
    // Trang đăng nhập và thông báo lỗi vẫn mở được khi API tạm mất kết nối.
  }
  return <html lang="vi"><body>
    <header className="header"><Link className="brand" href="/">{site.logo ? <img src={site.logo} alt={site.websiteName} style={{ maxWidth: 180, maxHeight: 60, objectFit: "contain" }} /> : site.websiteName}<span>Khám phá hành trình của bạn</span></Link>
      <nav><Link href="/search">Khám phá tour</Link><Link href="/cart">Giỏ hàng</Link><Link href="/admin">Quản trị</Link></nav>
    </header>
    <main>{children}</main>
    <footer><div className="row between"><div><strong>{site.websiteName}</strong><p>{site.phone} · {site.address}</p></div><Newsletter /></div></footer>
  </body></html>;
}
