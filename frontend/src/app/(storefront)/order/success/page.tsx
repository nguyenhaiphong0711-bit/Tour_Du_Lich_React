import Link from "next/link";
import { redirect } from "next/navigation";
import { serverApi } from "@/lib/api-server";
import { money } from "@/components/tours";
import OrderItems from "@/components/order-items";
import type { AdminOrder, PageData } from "@/types/api";
import PaymentButton from "@/components/payment-button";

export default async function OrderSuccess({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams({
    orderCode: String(params.orderCode || ""),
    phone: String(params.phone || "")
  });
  const result = await serverApi<PageData & { orderDetail: AdminOrder }>(
    `/order/success?${query}`
  );
  if (result.redirect) {
    redirect(result.redirect);
  }
  const order = result.data?.orderDetail;
  if (!order) {
    return <p>Không tìm thấy đơn hàng.</p>;
  }
  return (
    <main>
      <section
        className="section-11"
        style={{ paddingTop: 20 }}
      >
        <div className="container">
          <div className="inner-wrap">
            <h4
              style={{ color: order.status === "cancel" ? undefined : "green" }}
            >
              {order.status === "cancel"
                ? "Đơn đặt tour đã hủy."
                : "Đã nhận yêu cầu đặt tour. Vui lòng kiểm tra trạng thái thanh toán bên dưới."}
            </h4>
            <div className="inner-head">
              <div className="inner-title">Thông tin đơn hàng</div>
            </div>
            <p>Mã đơn hàng: {order.code}</p>
            <p>Tên khách hàng: {order.fullName}</p>
            <p>Số điện thoại: {order.phone}</p>
            {order.paymentReview && (
              <p
                role="alert"
                className="error"
              >
                Thanh toán cần được đối soát. Vui lòng liên hệ để xác nhận hoặc
                hoàn tiền.
              </p>
            )}
            {order.status === "cancel" && (
              <p className="error">
                Đơn đã hủy. Nếu hết hạn giữ chỗ, vui lòng đặt lại.
              </p>
            )}
            <p>
              {order.statusName} · {order.paymentStatusName}
            </p>
            <p>Phương thức: {order.paymentMethodName}</p>
            <p>Ngày đặt: {order.createdAtFormat}</p>
            {order.note && <p>Ghi chú: {order.note}</p>}
            <p className="price">{money(order.total || 0)}</p>
            {order.customItinerary && (
              <div className="panel">
                <h2>Lịch trình theo yêu cầu</h2>
                <p style={{ whiteSpace: "pre-wrap" }}>
                  {order.customItinerary}
                </p>
              </div>
            )}
            {order.paymentPlan === "deposit" && (
              <p>
                Đã thu {money(order.paidAmount || 0)} · Còn{" "}
                {money((order.total || 0) - (order.paidAmount || 0))}
                {order.balanceDueAt &&
                  " · Hạn " +
                    new Date(order.balanceDueAt).toLocaleDateString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh"
                    })}
              </p>
            )}
            {order.paymentMethod === "bank" &&
              result.data?.settingWebsiteInfo && (
                <div className="panel">
                  <h2>Thông tin chuyển khoản</h2>
                  <p>
                    {result.data.settingWebsiteInfo.bankName} ·{" "}
                    {result.data.settingWebsiteInfo.bankAccountNumber}
                  </p>
                  <p>
                    Chủ tài khoản:{" "}
                    {result.data.settingWebsiteInfo.bankAccountName}
                  </p>
                  <p>Nội dung chuyển khoản: {order.code}</p>
                </div>
              )}
            {order.paymentStatus !== "paid" &&
              order.status !== "cancel" &&
              ["vnpay", "zalopay"].includes(order.paymentMethod) && (
                <PaymentButton
                  path={`/order/payment-${order.paymentMethod}?${query}`}
                />
              )}
            <p>
              <Link href="/">Về trang chủ →</Link>
            </p>
          </div>
        </div>
      </section>
      <OrderItems
        order={order}
        storefront
      />
    </main>
  );
}
