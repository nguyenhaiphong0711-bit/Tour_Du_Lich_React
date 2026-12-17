import Link from "next/link";
import { redirect } from "next/navigation";
import { serverApi } from "@/lib/api-server";
import { money } from "@/components/tours";
import type { PageData } from "@/types/api";
import PaymentButton from "@/components/payment-button";

interface Order { code: string; fullName: string; phone: string; total: number; paymentMethod: string; paymentStatus: string; status: string; statusName: string; paymentStatusName: string; items: { name: string; quantityAdult: number; quantityChildren: number; quantityBaby: number }[] }

export default async function OrderSuccess({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams({ orderCode: String(params.orderCode || ""), phone: String(params.phone || "") });
  const result = await serverApi<PageData & { orderDetail: Order }>(`/order/success?${query}`);
  if(result.redirect) {
    redirect(result.redirect);
  }
  const order = result.data?.orderDetail;
  if(!order) {
    return <p>Không tìm thấy đơn hàng.</p>;
  }
  return <div className="panel"><p className="eyebrow">Thông tin đơn hàng</p><h1>{order.code}</h1><p>{order.fullName} · {order.phone}</p>
    <p>{order.statusName} · {order.paymentStatusName}</p><p className="price">{money(order.total)}</p>
    {order.paymentMethod === "bank" && result.data?.settingWebsiteInfo && <div className="panel"><h2>Thông tin chuyển khoản</h2><p>{result.data.settingWebsiteInfo.bankName} · {result.data.settingWebsiteInfo.bankAccountNumber}</p><p>Chủ tài khoản: {result.data.settingWebsiteInfo.bankAccountName}</p><p>Nội dung chuyển khoản: {order.code}</p></div>}
    {order.items.map((item, index) => <p key={index}>{item.name} — {item.quantityAdult} người lớn, {item.quantityChildren} trẻ em, {item.quantityBaby} em bé</p>)}
    {order.paymentStatus !== "paid" && order.status !== "cancel" && ["vnpay", "zalopay"].includes(order.paymentMethod) && <PaymentButton path={`/order/payment-${order.paymentMethod}?${query}`} />}
    <p><Link href="/">Về trang chủ →</Link></p></div>;
}
