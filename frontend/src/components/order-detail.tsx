import OrderItems from "./order-items";
import { money } from "./tours";
import type { AdminOrder, PaymentRecord } from "@/types/api";

const dateTime = (value?: string) => {
  if (!value || Number.isNaN(new Date(value).getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date(value));
};
const paymentStatus: Record<string, string> = {
  pending: "Đang chờ",
  paid: "Đã thanh toán",
  failed: "Thất bại"
};

export default function OrderDetail({
  order,
  payments
}: {
  order: AdminOrder;
  payments: PaymentRecord[];
}) {
  return (
    <>
      {(order.paymentReview ||
        (order.status === "cancel" &&
          order.paymentStatus === "paid" &&
          !order.paymentReviewResolvedAt)) && (
        <p
          role="alert"
          className="error"
        >
          Thanh toán cần được đối soát: đơn đã hủy, hết giữ chỗ hoặc có giao
          dịch lặp. Kiểm tra lịch sử giao dịch và đối soát hoàn tiền riêng.
        </p>
      )}
      {order.status === "cancel" && order.paymentStatus === "unpaid" && (
        <p className="error">
          Đơn đã hủy. Không mở lại đơn cũ; cần tạo đơn mới để kiểm tra số chỗ.
        </p>
      )}
      <section className="panel">
        <h2>Thông tin đơn {order.code}</h2>
        <dl className="order-facts">
          <div>
            <dt>Khách hàng</dt>
            <dd>
              {order.fullName} · {order.phone}
            </dd>
          </div>
          <div>
            <dt>Ngày đặt</dt>
            <dd>{dateTime(order.createdAt)}</dd>
          </div>
          <div>
            <dt>Ngày thanh toán</dt>
            <dd>{dateTime(order.paidAt)}</dd>
          </div>
          <div>
            <dt>Hạn giữ chỗ trực tuyến</dt>
            <dd>{dateTime(order.reservationExpiresAt)}</dd>
          </div>
          <div>
            <dt>Số chỗ đã hoàn</dt>
            <dd>{order.stockReleased ? "Đã hoàn" : "Chưa hoàn"}</dd>
          </div>
        </dl>
      </section>
      {order.customItinerary && (
        <section className="panel">
          <h2>Lịch trình theo yêu cầu</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{order.customItinerary}</p>
        </section>
      )}
      <OrderItems order={order} />
      <section className="panel">
        <h2>Lịch sử giao dịch trực tuyến</h2>
        {payments.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Cổng</th>
                  <th>Mã nội bộ</th>
                  <th>Mã tại cổng</th>
                  <th>Số tiền</th>
                  <th>Trạng thái</th>
                  <th>Thời gian</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{payment.provider.toUpperCase()}</td>
                    <td>{payment.reference}</td>
                    <td>{payment.providerTransaction || "—"}</td>
                    <td>{money(payment.amount)}</td>
                    <td>{paymentStatus[payment.status] || payment.status}</td>
                    <td>{dateTime(payment.paidAt || payment.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>
            Chưa có giao dịch trực tuyến. Thanh toán tiền mặt/chuyển khoản được
            theo dõi ở trạng thái đơn hàng.
          </p>
        )}
      </section>
    </>
  );
}
