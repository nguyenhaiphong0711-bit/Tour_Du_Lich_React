"use client";
import { useState } from "react";
export default function TourMap({
  stops
}: {
  stops: { name: string; lat: number; lng: number }[];
}) {
  const [selected, setSelected] = useState<number | null>(null);
  if (!stops.length) return null;
  const stop = selected === null ? null : stops[selected];
  return (
    <section className="tour-discovery">
      <h2>Bản đồ hành trình</h2>
      {stops.map((item, index) => (
        <button
          type="button"
          key={index}
          onClick={() => setSelected(index)}
        >
          {item.name}
        </button>
      ))}
      {stop && (
        <iframe
          title={stop.name}
          loading="lazy"
          width="100%"
          height="300"
          src={`https://www.openstreetmap.org/export/embed.html?bbox=${stop.lng - 0.02},${stop.lat - 0.02},${stop.lng + 0.02},${stop.lat + 0.02}&layer=mapnik&marker=${stop.lat},${stop.lng}`}
        />
      )}
    </section>
  );
}
