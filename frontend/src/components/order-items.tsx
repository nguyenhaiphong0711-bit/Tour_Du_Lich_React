import { money } from "./tours";
import type { AdminOrder } from "@/types/api";

export default function OrderItems({ order }: { order: AdminOrder }) {
  return (
    <section className="panel"><h2>Danh sách tour đã đặt</h2>
      {order.items?.length ? order.items.map((item, index) => <article className="order-line" key={`${item.tourId}-${index}`}>
        {item.avatar && <img src={item.avatar} alt={item.name || "Tour đã đặt"} />}
        <div><h3>{item.name || "Tour đã đặt"}</h3><p>Khởi hành tại: {item.cityName || item.locationFrom || "Chưa xác định"}</p>
          <p>Ngày khởi hành: {item.departureDateFormat || (item.departureDate ? new Date(item.departureDate).toLocaleDateString("vi-VN") : "Chưa xác định")}</p>
          <p>Người lớn: {item.quantityAdult} × {money(item.priceNewAdult || 0)}</p>
          <p>Trẻ em: {item.quantityChildren} × {money(item.priceNewChildren || 0)}</p>
          <p>Em bé: {item.quantityBaby} × {money(item.priceNewBaby || 0)}</p>
          <strong>Thành tiền: {money(item.quantityAdult * (item.priceNewAdult || 0) + item.quantityChildren * (item.priceNewChildren || 0) + item.quantityBaby * (item.priceNewBaby || 0))}</strong>
        </div>
      </article>) : <p>Đơn chưa có thông tin tour.</p>}
      <div className="cart-summary"><p>Tạm tính: {order.subTotal === undefined ? "—" : money(order.subTotal)}</p>
        <p>Giảm giá: {money(order.discount || 0)}{order.couponCode && ` · Mã ${order.couponCode}`}</p>
        <p>Tổng thanh toán: <strong className="price">{order.total === undefined ? "—" : money(order.total)}</strong></p>
      </div>
    </section>
  );
}
