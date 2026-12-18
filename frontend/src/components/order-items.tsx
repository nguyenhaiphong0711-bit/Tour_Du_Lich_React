import { money } from "./tours";
import type { AdminOrder } from "@/types/api";

export default function OrderItems({
  order,
  storefront = false
}: {
  order: AdminOrder;
  storefront?: boolean;
}) {
  if (storefront) {
    return (
      <section
        className="section-11"
        style={{ paddingTop: 20 }}
      >
        <div className="container">
          <div className="inner-wrap">
            <div className="inner-head">
              <div className="inner-title">Danh sách tour</div>
            </div>
            <div className="inner-tour-list">
              {order.items?.map((item, index) => (
                <article
                  className="inner-tour-item"
                  key={index}
                >
                  <div className="inner-actions" />
                  <div className="inner-product">
                    <div className="inner-image">
                      <img
                        src={
                          item.avatar || "/assets/images/tour-placeholder.svg"
                        }
                        alt={item.name}
                      />
                    </div>
                    <div className="inner-content">
                      <div className="inner-title">{item.name}</div>
                      <div className="inner-meta">
                        <div>
                          Ngày Khởi Hành:
                          <b>{item.departureDateFormat || "Đang cập nhật"}</b>
                        </div>
                        <div>
                          Khởi Hành Tại:<b>{item.cityName}</b>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="inner-quantity">
                    <div className="inner-label">Số Lượng Hành Khách</div>
                    <div className="inner-list">
                      {[
                        ["Người lớn", item.quantityAdult, item.priceNewAdult],
                        [
                          "Trẻ em",
                          item.quantityChildren,
                          item.priceNewChildren
                        ],
                        ["Em bé", item.quantityBaby, item.priceNewBaby]
                      ].map(([label, count, price]) => (
                        <div
                          className="inner-item"
                          key={label}
                        >
                          <div className="inner-item-label">{label}:</div>
                          <div className="inner-item-price">
                            <span>{count}</span>
                            <span>x</span>
                            <span className="inner-hl">
                              {Number(price || 0).toLocaleString("vi-VN")}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <div className="inner-list-price">
              {[
                ["Tạm tính:", order.subTotal],
                ["Giảm:", order.discount],
                ["Thanh toán:", order.total]
              ].map(([label, value], index) => (
                <div
                  className="inner-item"
                  key={label}
                >
                  <div className="inner-label">{label}</div>
                  <div
                    className={index === 2 ? "inner-price-hl" : "inner-price"}
                  >
                    {money(Number(value || 0))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="panel">
      <h2>Danh sách tour đã đặt</h2>
      {order.items?.length ? (
        order.items.map((item, index) => (
          <article
            className="order-line"
            key={`${item.tourId}-${index}`}
          >
            {item.avatar && (
              <img
                src={item.avatar}
                alt={item.name || "Tour đã đặt"}
              />
            )}
            <div>
              <h3>{item.name || "Tour đã đặt"}</h3>
              <p>
                Khởi hành tại:{" "}
                {item.cityName || item.locationFrom || "Chưa xác định"}
              </p>
              <p>
                Ngày khởi hành:{" "}
                {item.departureDateFormat ||
                  (item.departureDate
                    ? new Date(item.departureDate).toLocaleDateString("vi-VN")
                    : "Chưa xác định")}
              </p>
              <p>
                Người lớn: {item.quantityAdult} ×{" "}
                {money(item.priceNewAdult || 0)}
              </p>
              <p>
                Trẻ em: {item.quantityChildren} ×{" "}
                {money(item.priceNewChildren || 0)}
              </p>
              <p>
                Em bé: {item.quantityBaby} × {money(item.priceNewBaby || 0)}
              </p>
              <strong>
                Thành tiền:{" "}
                {money(
                  item.quantityAdult * (item.priceNewAdult || 0) +
                    item.quantityChildren * (item.priceNewChildren || 0) +
                    item.quantityBaby * (item.priceNewBaby || 0)
                )}
              </strong>
            </div>
          </article>
        ))
      ) : (
        <p>Đơn chưa có thông tin tour.</p>
      )}
      <div className="cart-summary">
        <p>
          Tạm tính: {order.subTotal === undefined ? "—" : money(order.subTotal)}
        </p>
        <p>
          Giảm giá: {money(order.discount || 0)}
          {order.couponCode && ` · Mã ${order.couponCode}`}
        </p>
        <p>
          Tổng thanh toán:{" "}
          <strong className="price">
            {order.total === undefined ? "—" : money(order.total)}
          </strong>
        </p>
      </div>
    </section>
  );
}
