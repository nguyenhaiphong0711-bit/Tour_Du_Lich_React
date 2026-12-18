"use client";
import { useState } from "react";

export default function TourGallery({
  images,
  name
}: {
  images: string[];
  name: string;
}) {
  const [selected, setSelected] = useState(0);
  const photos = [...new Set(images.filter(Boolean))];
  if (!photos.length) {
    return (
      <div className="panel muted">Ảnh hành trình đang được cập nhật.</div>
    );
  }
  const current = Math.min(selected, photos.length - 1);
  return (
    <section
      className="box-images tour-gallery"
      aria-label="Ảnh hành trình"
    >
      <div className="inner-images-main">
        <div className="inner-image">
          <img
            src={photos[current]}
            alt={`${name} · ảnh ${current + 1}`}
          />
        </div>
      </div>
      {photos.length > 1 && (
        <>
          <div className="inner-images-thumb">
            <div className="restored-thumbnails">
              {photos.map((photo, index) => (
                <button
                  className={`inner-image${current === index ? " active" : ""}`}
                  key={photo}
                  type="button"
                  aria-label={`Xem ảnh ${index + 1}`}
                  aria-pressed={current === index}
                  onClick={() => setSelected(index)}
                >
                  <img
                    src={photo}
                    alt=""
                  />
                </button>
              ))}
            </div>
          </div>
          <div className="gallery-controls">
            <button
              type="button"
              aria-label="Ảnh trước"
              onClick={() =>
                setSelected((current + photos.length - 1) % photos.length)
              }
            >
              ‹
            </button>
            <span aria-live="polite">
              {current + 1} / {photos.length}
            </span>
            <button
              type="button"
              aria-label="Ảnh sau"
              onClick={() => setSelected((current + 1) % photos.length)}
            >
              ›
            </button>
          </div>
        </>
      )}
    </section>
  );
}
