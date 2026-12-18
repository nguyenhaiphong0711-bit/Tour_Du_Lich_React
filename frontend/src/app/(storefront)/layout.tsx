import type { ReactNode } from "react";
import { serverApi } from "@/lib/api-server";
import StorefrontShell from "@/components/storefront-shell";
export default async function StorefrontLayout({
  children
}: {
  children: ReactNode;
}) {
  let data = {};
  try {
    data = (await serverApi("/site")).data || {};
  } catch {
    // Vẫn hiển thị khung website khi API chưa kết nối được.
  }
  return <StorefrontShell data={data}>{children}</StorefrontShell>;
}
