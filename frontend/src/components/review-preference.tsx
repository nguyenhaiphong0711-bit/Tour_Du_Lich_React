"use client";
import { useState } from "react";
import { api } from "@/lib/api-client";

export default function ReviewPreference({ initial }: { initial: boolean }) {
  const [enabled, setEnabled] = useState(initial);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const update = async (value: boolean) => {
    setBusy(true);
    setMessage("");
    try {
      await api("/customer/review-preference", {
        method: "PATCH",
        body: JSON.stringify({ enabled: value })
      });
      setEnabled(value);
      setMessage("Đã lưu tùy chọn.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel workflow-panel">
      <h2>Chăm sóc sau chuyến đi</h2>
      <label>
        <input
          type="checkbox"
          checked={enabled}
          disabled={busy}
          onChange={(event) => void update(event.target.checked)}
        />
        Nhận email mời đánh giá khi đơn hoàn thành
      </label>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
