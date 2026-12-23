"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { readSaved, writeSaved, type SavedKind } from "@/lib/saved-tours";

export default function TourActions({
  id,
  recordView = false
}: {
  id: string;
  recordView?: boolean;
}) {
  const [saved, setSaved] = useState(false);
  const [compared, setCompared] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (recordView)
      writeSaved(
        "viewed",
        [id, ...readSaved("viewed").filter((item) => item !== id)].slice(0, 12)
      );
    const refresh = () => {
      setSaved(readSaved("wishlist").includes(id));
      setCompared(readSaved("compare").includes(id));
    };
    refresh();
    window.addEventListener("tour-saved-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("tour-saved-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [id, recordView]);
  const toggle = (kind: SavedKind) => {
    const list = readSaved(kind);
    if (!list.includes(id) && kind === "compare" && list.length >= 4) {
      setMessage("Chỉ so sánh tối đa 4 tour.");
      return;
    }
    setMessage(
      writeSaved(
        kind,
        list.includes(id)
          ? list.filter((item) => item !== id)
          : [...list, id].slice(0, 100)
      )
        ? ""
        : "Không lưu được trên trình duyệt."
    );
  };
  return (
    <div className="tour-discovery-actions">
      <button
        type="button"
        aria-pressed={saved}
        onClick={() => toggle("wishlist")}
      >
        {saved ? "♥ Đã lưu" : "♡ Yêu thích"}
      </button>
      <button
        type="button"
        aria-pressed={compared}
        onClick={() => toggle("compare")}
      >
        {compared ? "Đã chọn so sánh" : "So sánh"}
      </button>
      {recordView && (
        <>
          <Link href="/saved">Tour đã lưu</Link>
          <Link href="/compare">Bảng so sánh</Link>
        </>
      )}
      {message && <small role="status">{message}</small>}
    </div>
  );
}
