import { Suspense } from "react";
import CustomerAccount from "@/components/customer-account";

export default function Page() {
  return (
    <main className="container business-page">
      <Suspense fallback={<p>Đang tải trang tài khoản...</p>}>
        <CustomerAccount />
      </Suspense>
    </main>
  );
}
