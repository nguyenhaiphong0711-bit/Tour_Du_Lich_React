import { Suspense } from "react";
import AdminPage from "@/components/admin-page";

export default async function Admin({
  params
}: {
  params: Promise<{ segments?: string[] }>;
}) {
  const { segments = [] } = await params;
  return (
    <Suspense fallback={<p>Đang tải quản trị…</p>}>
      <AdminPage path={segments.join("/")} />
    </Suspense>
  );
}
