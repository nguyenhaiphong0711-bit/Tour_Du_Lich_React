"use client";
import { useState } from "react";
import type { Tour } from "@/types/api";
export default function HomeSearch({ tours }: { tours: Tour[] }) {
  const [active, setActive] = useState("");
  const [destination, setDestination] = useState("");
  const [counts, setCounts] = useState([1, 0, 0]);
  return (
    <form
      className="inner-form"
      action="/search"
    >
      <div
        className={`inner-box inner-address${active === "destination" ? " active" : ""}`}
      >
        <div className="inner-input-group">
          <img
            className="inner-icon"
            src="/assets/images/icon-address.svg"
            alt=""
          />
          <input
            className="inner-input"
            placeholder="Bạn muốn đi đâu?"
            type="text"
            name="locationTo"
            aria-label="Điểm đến"
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
            onFocus={() => setActive("destination")}
          />
          <i className="fa-solid fa-angle-down inner-down" />
        </div>
        <div className="inner-suggest">
          <div className="inner-suggest-title">
            <i className="fa-solid fa-location-dot" />
            Gợi ý hành trình
          </div>
          <div className="inner-suggest-list">
            {tours.map((tour) => (
              <div
                className="inner-item"
                key={tour.id}
                onMouseDown={() => {
                  setDestination(tour.name);
                  setActive("");
                }}
              >
                <div className="inner-item-image">
                  <img
                    src={tour.avatar || "/assets/images/tour-placeholder.svg"}
                    alt={tour.name}
                  />
                </div>
                <div className="inner-item-content">
                  <div className="inner-item-title">{tour.name}</div>
                  <div className="inner-item-desc">
                    {tour.time || "Xem thông tin hành trình"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div
        className={`inner-box inner-user${active === "guests" ? " active" : ""}`}
      >
        <div
          className="inner-input-group"
          onClick={() => setActive(active === "guests" ? "" : "guests")}
        >
          <img
            className="inner-icon"
            src="/assets/images/icon-user.svg"
            alt=""
          />
          <input
            className="inner-input"
            readOnly
            value={`NL: ${counts[0]}, TE: ${counts[1]}, EB: ${counts[2]}`}
            aria-label="Số lượng hành khách"
          />
          <i className="fa-solid fa-angle-down inner-down" />
        </div>
        <div className="inner-quantity">
          {["Người lớn", "Trẻ em", "Em bé"].map((label, index) => (
            <div
              className="inner-item"
              key={label}
            >
              <div className="inner-label">{label}</div>
              <div className="inner-count">
                <button
                  type="button"
                  className="inner-down"
                  aria-label={`Giảm ${label}`}
                  onClick={() =>
                    setCounts((values) =>
                      values.map((value, i) =>
                        i === index ? Math.max(0, value - 1) : value
                      )
                    )
                  }
                >
                  -
                </button>
                <input
                  className="inner-number"
                  readOnly
                  value={counts[index]}
                  name={["stockAdult", "stockChildren", "stockBaby"][index]}
                />
                <button
                  type="button"
                  className="inner-up"
                  aria-label={`Tăng ${label}`}
                  onClick={() =>
                    setCounts((values) =>
                      values.map((value, i) =>
                        i === index ? value + 1 : value
                      )
                    )
                  }
                >
                  +
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="inner-box inner-calendar">
        <div className="inner-input-group">
          <img
            className="inner-icon"
            src="/assets/images/icon-calendar.svg"
            alt=""
          />
          <input
            className="inner-input"
            aria-label="Lịch khởi hành"
            type="date"
            name="departureDate"
            onFocus={() => setActive("")}
          />
        </div>
      </div>
      <button className="inner-button">
        <i className="fa-solid fa-magnifying-glass" />
        Tìm Kiếm
      </button>
    </form>
  );
}
