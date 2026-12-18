import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./original-admin.css";
import "./original-client.css";
import "./globals.css";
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
