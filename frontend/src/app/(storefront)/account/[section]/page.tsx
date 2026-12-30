import { Suspense } from "react";
import { notFound } from "next/navigation";
import CustomerAccount, {
  type AccountSection
} from "@/components/customer-account";

const sections: AccountSection[] = [
  "overview",
  "profile",
  "orders",
  "payments",
  "rewards",
  "requests",
  "waitlist",
  "guide-reviews",
  "tickets",
  "notifications",
  "support"
];

export default async function Page({
  params
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!sections.includes(section as AccountSection)) notFound();

  return (
    <main className="container business-page">
      <Suspense fallback={<p>Đang tải trang tài khoản...</p>}>
        <CustomerAccount section={section as AccountSection} />
      </Suspense>
    </main>
  );
}
