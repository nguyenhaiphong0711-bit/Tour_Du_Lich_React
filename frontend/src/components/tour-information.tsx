"use client";
import { useState } from "react";
export default function TourInformation({ html }: { html: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`box-tour-info${open ? " active" : ""}`}>
      <div className="inner-title">Thông Tin Tour</div>
      <div
        className="inner-content html"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <div className="inner-read-more">
        <button
          className="button-outline"
          type="button"
          onClick={() => setOpen(!open)}
        >
          {open ? "Thu gọn" : "Xem tất cả"}
        </button>
      </div>
    </div>
  );
}
