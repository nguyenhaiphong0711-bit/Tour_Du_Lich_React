import Link from "next/link";
import { redirect } from "next/navigation";
import { serverApi } from "@/lib/api-server";
import { money } from "@/components/tours";
import OrderItems from "@/components/order-items";
import type { AdminOrder, PageData } from "@/types/api";
import PaymentButton from "@/components/payment-button";

export default async function OrderSuccess({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams({ orderCode: String(params.orderCode || ""), phone: String(params.phone || "") });
  const result = await serverApi<PageData & { orderDetail: AdminOrder }>(`/order/success?${query}`);
  if(result.redirect) {
    redirect(result.redirect);
  }
  const order = result.data?.orderDetail;
  if(!order) {
    return <p>Không tìm thấy đơn hàng.</p>;
  }
  return <><div className="panel"><p className="eyebrow">Thông tin đơn hàng</p><h1>{order.code}</h1><p>{order.fullName} · {order.phone}</p>
    {order.paymentReview && <p role="alert" className="error">Thanh toán cần được đối soát. Vui lòng liên hệ để xác nhận hoặc hoàn tiền.</p>}
    {order.status === "cancel" && <p className="error">Đơn đã hủy. Nếu hết hạn giữ chỗ, vui lòng đặt lại.</p>}
    <p>{order.statusName} · {order.paymentStatusName}</p><p>Phương thức: {order.paymentMethodName}</p><p>Ngày đặt: {order.createdAtFormat}</p>{order.note && <p>Ghi chú: {order.note}</p>}<p className="price">{money(order.total || 0)}</p>
    {order.paymentMethod === "bank" && result.data?.settingWebsiteInfo && <div className="panel"><h2>Thông tin chuyển khoản</h2><p>{result.data.settingWebsiteInfo.bankName} · {result.data.settingWebsiteInfo.bankAccountNumber}</p><p>Chủ tài khoản: {result.data.settingWebsiteInfo.bankAccountName}</p><p>Nội dung chuyển khoản: {order.code}</p></div>}
    {order.paymentStatus !== "paid" && order.status !== "cancel" && ["vnpay", "zalopay"].includes(order.paymentMethod) && <PaymentButton path={`/order/payment-${order.paymentMethod}?${query}`} />}
    <p><Link href="/">Về trang chủ →</Link></p></div><OrderItems order={order} /></>;
}
