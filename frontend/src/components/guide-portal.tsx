"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import QrScanner from "./qr-scanner";

type Group = {
  orderCode: string;
  guest: string;
  tour: string;
  departureDate: string;
  checkedAt?: string;
};
export default function GuidePortal() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const onScan = useCallback((value: string) => setToken(value), []);
  const load = useCallback(async () => {
    const result = await api<{ groups: Group[] }>("/admin/guide/list");
    setGroups(result.data?.groups || []);
  }, []);
  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [load]);
  const check = (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    void (async () => {
      try {
        const result = await api<{ guest: string; tour: string }>(
          "/admin/guide/check-in",
          {
            method: "POST",
            body: JSON.stringify({ token: token.trim() })
          }
        );
        setMessage(
          "Đã check-in " + result.data?.guest + " · " + result.data?.tour
        );
        setToken("");
        await load();
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Không thể check-in."
        );
      } finally {
        setBusy(false);
      }
    })();
  };
  return (
    <section className="panel workflow-panel business-page">
      <h2>Đoàn được giao</h2>
      {message && <p role="status">{message}</p>}
      <QrScanner onScan={onScan} />
      <form
        className="business-form"
        onSubmit={check}
      >
        <label>
          Mã vé từ máy quét QR
          <input
            required
            pattern="[a-f0-9]{48}"
            value={token}
            onChange={(event) => setToken(event.target.value)}
          />
        </label>
        <button disabled={busy}>Check-in</button>
      </form>
      {!groups.length && (
        <p>Chưa có khách đã thanh toán trong đoàn được giao.</p>
      )}
      {groups.map((row) => (
        <article
          className="business-row"
          key={row.orderCode + row.tour}
        >
          <strong>
            {row.guest} · {row.tour}
          </strong>
          <p>
            {row.orderCode} ·{" "}
            {new Date(row.departureDate).toLocaleDateString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh"
            })}
          </p>
          <p>{row.checkedAt ? "Đã check-in" : "Chưa check-in"}</p>
        </article>
      ))}
    </section>
  );
}
