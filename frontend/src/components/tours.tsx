import Link from "next/link";
import TourActions from "./tour-actions";
import type { Tour } from "@/types/api";
export const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    value || 0
  );
export function TourGrid({ tours }: { tours: Tour[] }) {
  if (!tours.length) {
    return <p className="no-data">Chưa có tour trong danh sách này.</p>;
  }
  return (
    <>
      {tours.map((tour) => (
        <article
          className="product-item"
          key={tour.id}
        >
          <div className="inner-image">
            <Link href={`/tour/${tour.slug}`}>
              <img
                alt={tour.name}
                src={tour.avatar || "/assets/images/tour-placeholder.svg"}
              />
            </Link>
          </div>
          {!tour.managedDepartures && (
            <div className="inner-discount">
              <i className="fa-solid fa-bolt" />
              Giảm -
              {tour.priceAdult > 0
                ? Math.max(
                    0,
                    Math.floor(
                      ((tour.priceAdult - tour.priceNewAdult) /
                        tour.priceAdult) *
                        100
                    )
                  )
                : 0}
              %
            </div>
          )}
          <div className="inner-content">
            <h3 className="inner-title">
              <Link href={`/tour/${tour.slug}`}>{tour.name}</Link>
            </h3>
            {tour.managedDepartures ? (
              <p>Xem giá theo lịch khởi hành</p>
            ) : (
              <div className="inner-prices">
                <div className="inner-price-old">
                  {Number(tour.priceAdult || 0).toLocaleString("vi-VN")}
                  <span className="inner-unit">đ</span>
                </div>
                <div className="inner-price-new">
                  {Number(tour.priceNewAdult || 0).toLocaleString("vi-VN")}
                  <span className="inner-unit">đ</span>
                </div>
              </div>
            )}
            <div className="inner-desc">
              <div className="inner-desc-item">
                Ngày Khởi Hành:
                <b>
                  {tour.managedDepartures
                    ? "Nhiều lịch"
                    : tour.departureDateFormat || "Đang cập nhật"}
                </b>
              </div>
              <div className="inner-desc-item">
                Thời Gian:<b>{tour.time}</b>
              </div>
            </div>
            {!tour.managedDepartures && (
              <div className="inner-meta">
                <div className="inner-stock">
                  <div className="inner-label">Số chỗ còn:</div>
                  <div className="inner-number">{tour.stockAdult || 0}</div>
                </div>
              </div>
            )}
          </div>
          <TourActions id={tour.id} />
        </article>
      ))}
    </>
  );
}
