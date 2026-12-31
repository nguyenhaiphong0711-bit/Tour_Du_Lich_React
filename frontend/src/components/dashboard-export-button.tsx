"use client";

import { useState } from "react";

export default function DashboardExportButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const exportReport = async () => {
    setBusy(true);
    setError("");
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
      const response = await fetch(base + "/admin/dashboard/export", {
        credentials: "include",
        cache: "no-store"
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(
          result?.message || "Không xuất được báo cáo dashboard."
        );
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "dashboard-quan-tri.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Không xuất được báo cáo dashboard."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dashboard-export-control">
      <button
        className="btn btn-outline btn-sm"
        type="button"
        disabled={busy}
        onClick={() => void exportReport()}
      >
        {busy ? "Đang tạo Excel…" : "Xuất Excel"}
      </button>
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
