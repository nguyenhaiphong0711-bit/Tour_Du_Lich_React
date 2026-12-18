"use client";
import { useContext, useState } from "react";
import { CatalogFilters } from "./catalog-layout";
import { TourGrid } from "./tours";
import type { Tour } from "@/types/api";
export default function TourResults({ tours }: { tours: Tour[] }) {
  const openFilter = useContext(CatalogFilters);
  const [sort, setSort] = useState("hot");
  const sorted = [...tours];
  if (sort === "asc" || sort === "desc") {
    sorted.sort(
      (a, b) => (a.priceNewAdult - b.priceNewAdult) * (sort === "asc" ? 1 : -1)
    );
  }
  return (
    <>
      <div className="inner-info-2">
        <div className="inner-sort">
          <div className="inner-label">Sắp xếp :</div>
          {[
            ["asc", "Giá tăng dần", "square-caret-up"],
            ["desc", "Giá giảm dần", "square-caret-down"],
            ["hot", "Khuyến Mại Hot", "tag"],
            ["view", "Xem Nhiều", "eye"]
          ].map(([value, label, icon]) => (
            <button
              className={`inner-item${sort === value ? " active" : ""}`}
              key={value}
              onClick={() => setSort(value)}
            >
              {label}
              <i className={`fa-solid fa-${icon}`} />
            </button>
          ))}
        </div>
        <div className="inner-total-item">
          Tất cả: <b>{tours.length} Tour</b>
        </div>
        <button
          className="inner-filter-mobile"
          aria-label="Bộ lọc"
          onClick={openFilter}
        >
          Bộ Lọc
          <i className="fa-solid fa-filter" />
        </button>
      </div>
      <div className="inner-product-list">
        <TourGrid tours={sorted} />
      </div>
    </>
  );
}
