import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./original-admin.css";
import "./original-client.css";
import "./globals.css";
import "./chat.css";
import "./admin-workflows.css";
import "./storefront-index.css";
export const metadata: Metadata = {
  title: { default: "Tour Du Lịch", template: "%s | Tour Du Lịch" }
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
