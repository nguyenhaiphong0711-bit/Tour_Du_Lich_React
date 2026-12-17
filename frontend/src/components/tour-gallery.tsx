"use client";
import { useState } from "react";

export default function TourGallery({ images, name }: { images: string[]; name: string }) {
  const [selected, setSelected] = useState(0);
  const photos = [...new Set(images.filter(Boolean))];
  if(!photos.length) {
    return <div className="panel muted">Ảnh hành trình đang được cập nhật.</div>;
  }
  const current = Math.min(selected, photos.length - 1);
  return <section className="tour-gallery" aria-label="Ảnh hành trình">
    <img className="cover" src={photos[current]} alt={`${name} · ảnh ${current + 1}`} />
    {photos.length > 1 && <><div className="row between"><button type="button" className="secondary" onClick={() => setSelected((current + photos.length - 1) % photos.length)}>Ảnh trước</button><span aria-live="polite">{current + 1} / {photos.length}</span><button type="button" className="secondary" onClick={() => setSelected((current + 1) % photos.length)}>Ảnh sau</button></div>
      <div className="gallery-thumbnails">{photos.map((photo, index) => <button key={photo} type="button" aria-label={`Xem ảnh ${index + 1}`} aria-pressed={current === index} onClick={() => setSelected(index)}><img src={photo} alt="" /></button>)}</div></>}
  </section>;
}
