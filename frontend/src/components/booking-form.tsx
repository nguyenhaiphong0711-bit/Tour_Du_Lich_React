"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { CartItem, Tour } from "@/types/api";
import { readCart, saveCart } from "@/lib/cart";
import { api, ApiError } from "@/lib/api-client";

export { readCart } from "@/lib/cart";

import { money } from "./tours";

export default function BookingForm({ tour }: { tour: Tour }) {
  const [message, setMessage] = useState("");
  const router = useRouter();
  const [departureId, setDepartureId] = useState(
    tour.departures?.[0]?.id || ""
  );
  const departure = tour.departures?.find((item) => item.id === departureId);
  const inventory = departure || tour;
  const [waitlistPartySize, setWaitlistPartySize] = useState(
    Math.max(
      1,
      inventory.stockAdult + inventory.stockChildren + inventory.stockBaby + 1
    )
  );
  const [waitlistMessage, setWaitlistMessage] = useState("");
  const [waitlistLoginRequired, setWaitlistLoginRequired] = useState(false);
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const [quantities, setQuantities] = useState([
    inventory.stockAdult > 0 ? 1 : 0,
    0,
    0
  ]);
  const prices = [
    inventory.priceNewAdult,
    inventory.priceNewChildren,
    inventory.priceNewBaby
  ];
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const item: CartItem = {
      tourId: tour.id,
      ...(departureId ? { departureId } : {}),
      locationFrom: String(form.get("locationFrom")),
      checked: true,
      quantityAdult: Number(form.get("quantityAdult")),
      quantityChildren: Number(form.get("quantityChildren")),
      quantityBaby: Number(form.get("quantityBaby"))
    };
    if (item.quantityAdult + item.quantityChildren + item.quantityBaby < 1) {
      setMessage("Vui lòng chọn ít nhất một hành khách.");
      return;
    }
    const cart = readCart().filter(
      (record) =>
        record.tourId !== item.tourId ||
        record.locationFrom !== item.locationFrom ||
        record.departureId !== item.departureId
    );
    if (cart.length >= 100) {
      setMessage(
        "Giỏ hàng đã có 100 tour. Vui lòng bỏ bớt tour trước khi thêm."
      );
      return;
    }
    if (!saveCart([...cart, item])) {
      setMessage(
        "Chưa lưu được giỏ hàng trên trình duyệt này. Vui lòng kiểm tra quyền lưu trữ."
      );
      return;
    }
    router.push("/cart");
  };
  const joinWaitlist = async () => {
    setWaitlistBusy(true);
    setWaitlistMessage("");
    setWaitlistLoginRequired(false);
    try {
      await api("/customer/waitlist", {
        method: "POST",
        body: JSON.stringify({
          tourId: tour.id,
          ...(tour.managedDepartures && departureId
            ? { departureId }
            : {}),
          partySize: waitlistPartySize
        })
      });
      setWaitlistMessage(
        "Đã thêm vào danh sách chờ. Chị có thể theo dõi trong mục Tài khoản → Danh sách chờ."
      );
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        setWaitlistLoginRequired(true);
      }
      setWaitlistMessage(
        reason instanceof Error
          ? reason.message
          : "Chưa đăng ký được. Vui lòng thử lại."
      );
    } finally {
      setWaitlistBusy(false);
    }
  };
  const waitlistFields = (
    <>
      <label>
        Số khách cần chỗ
        <input
          type="number"
          min="1"
          max="99"
          value={waitlistPartySize}
          onChange={(event) =>
            setWaitlistPartySize(Math.max(1, Number(event.target.value)))
          }
        />
      </label>
      {tour.managedDepartures && !departureId && (
        <p>Tour chưa có lịch khởi hành để đăng ký chờ.</p>
      )}
      <button
        className="inner-button-add-cart"
        type="button"
        disabled={waitlistBusy || (tour.managedDepartures && !departureId)}
        onClick={() => void joinWaitlist()}
      >
        {waitlistBusy ? "Đang đăng ký..." : "Đăng ký danh sách chờ"}
      </button>
      {waitlistMessage && (
        <p className="tour-waitlist-message" role="status">
          {waitlistMessage}
        </p>
      )}
      {waitlistLoginRequired && (
        <Link
          href={"/account?returnTo=" + encodeURIComponent("/tour/" + tour.slug)}
        >
          Đăng nhập hoặc tạo tài khoản
        </Link>
      )}
    </>
  );
  return (
    <form
      className="box-tour-detail"
      onSubmit={submit}
    >
      <div className="inner-title-main">Chuyến Đi Của Bạn</div>
      <div className="inner-product">
        <div className="inner-image">
          <img
            src={tour.avatar || "/assets/images/tour-placeholder.svg"}
            alt={tour.name}
          />
        </div>
        <div className="inner-info">
          <div className="inner-title">{tour.name}</div>
        </div>
      </div>
      <div className="inner-meta">
        <div className="inner-item">
          <i className="fa-solid fa-calendar-days" />
          <span>Thời Gian:</span>
          <span className="inner-hl">{tour.time}</span>
        </div>
        <div className="inner-item">
          <i className="fa-solid fa-car" />
          <span>Phương Tiện:</span>
          <span className="inner-hl">{tour.vehicle}</span>
        </div>
        <div className="inner-item">
          <i className="fa-solid fa-calendar-days" />
          <span>Ngày Khởi Hành:</span>
          <span className="inner-hl">
            {departure
              ? new Date(departure.departureDate).toLocaleDateString("vi-VN", {
                  timeZone: "Asia/Ho_Chi_Minh"
                })
              : tour.departureDateFormat}
          </span>
        </div>
      </div>
      {tour.managedDepartures && (
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="booking-departure"
          >
            Lịch khởi hành
          </label>
          <select
            id="booking-departure"
            required
            value={departureId}
            onChange={(event) => {
              setDepartureId(event.target.value);
              const next = tour.departures?.find(
                (item) => item.id === event.target.value
              );
              setQuantities([
                next?.stockAdult ? 1 : 0,
                0,
                0
              ]);
              setWaitlistPartySize(
                Math.max(
                  1,
                  (next?.stockAdult || 0) +
                    (next?.stockChildren || 0) +
                    (next?.stockBaby || 0) +
                    1
                )
              );
            }}
          >
            {tour.departures?.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {new Date(item.departureDate).toLocaleDateString("vi-VN", {
                  timeZone: "Asia/Ho_Chi_Minh"
                })}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="inner-group">
        <label
          className="inner-label"
          htmlFor="booking-location"
        >
          Khởi Hành Tại:
        </label>
        <select
          id="booking-location"
          name="locationFrom"
          required
        >
          {tour.cityList?.map((city) => (
            <option
              key={city.id}
              value={city.id}
            >
              {city.name}
            </option>
          ))}
        </select>
      </div>
      <div className="inner-group">
        <div className="inner-label">Số Lượng Hành Khách</div>
        <div className="inner-list">
          {[
            ["quantityAdult", "Người lớn", inventory.stockAdult],
            ["quantityChildren", "Trẻ em", inventory.stockChildren],
            ["quantityBaby", "Em bé", inventory.stockBaby]
          ].map(([name, label, stock], index) => (
            <div
              className="inner-item"
              key={name}
            >
              <label
                className="inner-item-label"
                htmlFor={String(name)}
              >
                {label}:
              </label>
              <div className="inner-item-input">
                <input
                  id={String(name)}
                  aria-label={String(label)}
                  name={String(name)}
                  type="number"
                  min="0"
                  max={Number(stock)}
                  value={quantities[index]}
                  onChange={(event) =>
                    setQuantities((values) =>
                      values.map((value, item) =>
                        item === index ? Number(event.target.value) : value
                      )
                    )
                  }
                  required
                />
              </div>
              <div className="inner-item-price">
                <span>{quantities[index]}</span>
                <span>x</span>
                <span className="inner-hl">
                  {Number(prices[index] || 0).toLocaleString("vi-VN")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="inner-total">
        <div className="inner-label">Tổng cộng:</div>
        <div className="inner-price">
          {money(
            quantities.reduce(
              (total, value, index) => total + value * (prices[index] || 0),
              0
            )
          )}
        </div>
      </div>
      {message && (
        <p
          className="error"
          role="alert"
        >
          {message}
        </p>
      )}
      {tour.canBook && !!tour.cityList?.length ? (
        <>
          <button
            className="inner-button-add-cart"
            aria-label="Thêm vào giỏ hàng"
          >
            Thêm Vào Giỏ Hàng
          </button>
          <details className="tour-waitlist-details">
            <summary>Nhóm đông hơn số chỗ còn lại?</summary>
            <div className="tour-waitlist-signup">
              <strong>Đăng ký chờ thêm chỗ</strong>
              <p>
                Chọn tổng số khách cần đi. Hệ thống chỉ nhận hồ sơ khi lịch
                không còn đủ chỗ cho cả nhóm.
              </p>
              {waitlistFields}
            </div>
          </details>
        </>
      ) : (
        <div className="tour-waitlist-signup">
          <strong>Đăng ký chờ chỗ</strong>
          <p>
            Lịch này chưa đủ chỗ. Đăng ký để bộ phận điều hành liên hệ khi có
            thể hỗ trợ.
          </p>
          {waitlistFields}
        </div>
      )}
    </form>
  );
}
