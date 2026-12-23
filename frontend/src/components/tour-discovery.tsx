"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { readSaved, writeSaved } from "@/lib/saved-tours";
import type { Tour } from "@/types/api";
import { money } from "./tours";

export default function TourDiscovery({
  mode
}: {
  mode: "wishlist" | "compare" | "recommend";
}) {
  const [tours, setTours] = useState<Tour[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let controller: AbortController | undefined;
    const load = () => {
      controller?.abort();
      controller = new AbortController();
      const ids = readSaved(mode === "recommend" ? "viewed" : mode);
      if (!ids.length && mode !== "recommend") {
        setTours([]);
        return;
      }
      api<{ tours: Tour[] }>(
        "/discovery?ids=" +
          ids.join(",") +
          (mode === "recommend" ? "&mode=recommend" : ""),
        { signal: controller.signal }
      )
        .then((result) => {
          setTours(result.data?.tours || []);
          setError("");
        })
        .catch((error) => {
          if (error.name !== "AbortError") setError(error.message);
        });
    };
    load();
    window.addEventListener("tour-saved-change", load);
    window.addEventListener("storage", load);
    return () => {
      controller?.abort();
      window.removeEventListener("tour-saved-change", load);
      window.removeEventListener("storage", load);
    };
  }, [mode]);
  if (mode === "recommend" && !tours.length) return null;
  return (
    <section className="tour-discovery">
      <h2>
        {mode === "wishlist"
          ? "Tour yêu thích"
          : mode === "compare"
            ? "So sánh tour"
            : "Gợi ý cho bạn"}
      </h2>
      {error && <p role="alert">{error}</p>}
      {!tours.length && (
        <p>
          Chưa có tour. <Link href="/search">Khám phá tour</Link>
        </p>
      )}
      <div className="tour-discovery-grid">
        {tours.map((tour) => (
          <article key={tour.id}>
            <Link href={`/tour/${tour.slug}`}>
              <img
                src={tour.avatar || "/assets/images/tour-placeholder.svg"}
                alt=""
              />
              <strong>{tour.name}</strong>
            </Link>
            <p>
              {tour.managedDepartures
                ? "Xem giá theo lịch"
                : "Giá người lớn · " + money(tour.priceNewAdult)}
            </p>
            <p>Thời gian · {tour.time || "Đang cập nhật"}</p>
            <p>
              Khởi hành ·{" "}
              {tour.managedDepartures ? "Nhiều lịch" : tour.departureDateFormat}
            </p>
            {mode !== "recommend" && (
              <button
                type="button"
                onClick={() =>
                  writeSaved(
                    mode,
                    readSaved(mode).filter((id) => id !== tour.id)
                  )
                }
              >
                Bỏ khỏi danh sách
              </button>
            )}
          </article>
        ))}
      </div>
      {mode === "recommend" && (
        <p>
          <Link href="/saved">Tour yêu thích</Link> ·{" "}
          <Link href="/compare">So sánh tour</Link>
        </p>
      )}
    </section>
  );
}
