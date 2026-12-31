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
type GuideFeedback = {
  tourName: string;
  rating: number;
  content: string;
  createdAt: string;
};
type GuideResult = {
  groups: Group[];
  feedbackSummary: {
    total: number;
    averageRating: number;
    punctuality: number;
    communication: number;
    professionalism: number;
    safety: number;
  };
  recentFeedback: GuideFeedback[];
};
export default function GuidePortal() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [feedbackSummary, setFeedbackSummary] = useState<
    GuideResult["feedbackSummary"]
  >({
    total: 0,
    averageRating: 0,
    punctuality: 0,
    communication: 0,
    professionalism: 0,
    safety: 0
  });
  const [recentFeedback, setRecentFeedback] = useState<GuideFeedback[]>([]);
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const onScan = useCallback((value: string) => setToken(value), []);
  const load = useCallback(async () => {
    const result = await api<GuideResult>("/admin/guide/list");
    setGroups(result.data?.groups || []);
    setFeedbackSummary(
      result.data?.feedbackSummary || {
        total: 0,
        averageRating: 0,
        punctuality: 0,
        communication: 0,
        professionalism: 0,
        safety: 0
      }
    );
    setRecentFeedback(result.data?.recentFeedback || []);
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
      <section className="guide-feedback-performance">
        <div>
          <h3>Chất lượng phục vụ</h3>
          <p>
            Điểm từ phản hồi đã công khai của khách trong các đoàn bạn được
            giao.
          </p>
        </div>
        <div className="guide-feedback-performance-metrics">
          {[
            ["Điểm chung", feedbackSummary.averageRating],
            ["Đúng giờ", feedbackSummary.punctuality],
            ["Giao tiếp", feedbackSummary.communication],
            ["Chuyên nghiệp", feedbackSummary.professionalism],
            ["An toàn", feedbackSummary.safety]
          ].map(([label, value]) => (
            <div key={String(label)}>
              <strong>
                {feedbackSummary.total ? Number(value).toFixed(1) : "—"}
              </strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
        <p>{feedbackSummary.total} phản hồi đã công khai</p>
        {recentFeedback.length > 0 && (
          <div className="guide-feedback-performance-list">
            {recentFeedback.map((item, index) => (
              <article key={item.createdAt + ":" + index}>
                <strong>
                  {item.tourName} · {item.rating}/5 sao
                </strong>
                <p>{item.content}</p>
              </article>
            ))}
          </div>
        )}
      </section>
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
