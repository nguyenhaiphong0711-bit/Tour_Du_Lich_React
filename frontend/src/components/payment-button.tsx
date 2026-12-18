"use client";
import { useState } from "react";
import { api } from "@/lib/api-client";

export default function PaymentButton({ path }: { path: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pay = async () => {
    setBusy(true);
    try {
      const result = await api(path);
      if (!result.redirect) {
        throw new Error("Chưa nhận được địa chỉ thanh toán.");
      }
      const url = new URL(result.redirect, window.location.origin);
      if (!["https:", "http:"].includes(url.protocol)) {
        throw new Error("Địa chỉ thanh toán không hợp lệ.");
      }
      window.location.assign(url.href);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Chưa mở được thanh toán."
      );
      setBusy(false);
    }
  };
  return (
    <>
      {error && (
        <p
          role="alert"
          className="error"
        >
          {error}
        </p>
      )}
      <button
        disabled={busy}
        onClick={pay}
      >
        {busy ? "Đang mở thanh toán…" : "Thanh toán trực tuyến"}
      </button>
    </>
  );
}
