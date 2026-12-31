"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type Feedback = {
  id: string;
  rating: number;
  punctuality: number;
  communication: number;
  professionalism: number;
  safety: number;
  content: string;
  status: string;
  adminResponse: string;
  respondedAt: string | null;
  version: number;
  createdAt: string;
};
type EligibleTrip = {
  orderId: string;
  orderCode: string;
  tourId: string;
  tourName: string;
  departureDate: string | null;
  guidePartnerId: string;
  guideName: string;
  feedback: Feedback | null;
};
type Result = { items: EligibleTrip[] };

const statusLabel: Record<string, string> = {
  published: "Đã ghi nhận",
  under_review: "Đang được xem xét",
  hidden: "Đã tiếp nhận riêng"
};
const labels = [
  ["punctuality", "Đúng giờ"],
  ["communication", "Giao tiếp"],
  ["professionalism", "Chuyên nghiệp"],
  ["safety", "An toàn"]
] as const;

function RatingField({
  label,
  value,
  onChange
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <label className="guide-feedback-rating-field">
      <span>{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {[5, 4, 3, 2, 1].map((score) => (
          <option
            key={score}
            value={score}
          >
            {score} sao
          </option>
        ))}
      </select>
    </label>
  );
}

function FeedbackCard({
  item,
  onSave
}: {
  item: EligibleTrip;
  onSave: () => Promise<void>;
}) {
  const [rating, setRating] = useState(item.feedback?.rating || 5);
  const [scores, setScores] = useState({
    punctuality: item.feedback?.punctuality || 5,
    communication: item.feedback?.communication || 5,
    professionalism: item.feedback?.professionalism || 5,
    safety: item.feedback?.safety || 5
  });
  const [content, setContent] = useState(item.feedback?.content || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setRating(item.feedback?.rating || 5);
    setScores({
      punctuality: item.feedback?.punctuality || 5,
      communication: item.feedback?.communication || 5,
      professionalism: item.feedback?.professionalism || 5,
      safety: item.feedback?.safety || 5
    });
    setContent(item.feedback?.content || "");
  }, [item.feedback]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const body = {
      orderId: item.orderId,
      guidePartnerId: item.guidePartnerId,
      rating,
      ...scores,
      content
    };
    try {
      if (item.feedback) {
        await api("/customer/guide-reviews/" + item.feedback.id, {
          method: "PATCH",
          body: JSON.stringify({ ...body, version: item.feedback.version })
        });
      } else {
        await api("/customer/guide-reviews", {
          method: "POST",
          body: JSON.stringify(body)
        });
      }
      await onSave();
      setNotice(
        item.feedback ? "Đã cập nhật phản hồi." : "Cảm ơn bạn đã gửi đánh giá."
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Chưa gửi được đánh giá."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="guide-feedback-customer-card">
      <header>
        <div>
          <span className="customer-account-eyebrow">
            {item.orderCode} ·{" "}
            {item.departureDate
              ? new Date(item.departureDate).toLocaleDateString("vi-VN", {
                  timeZone: "Asia/Ho_Chi_Minh"
                })
              : "Ngày khởi hành"}
          </span>
          <h3>{item.tourName}</h3>
          <p>
            Hướng dẫn viên: <strong>{item.guideName}</strong>
          </p>
        </div>
        {item.feedback && (
          <span className="guide-feedback-status">
            {statusLabel[item.feedback.status] || item.feedback.status}
          </span>
        )}
      </header>
      <form onSubmit={(event) => void submit(event)}>
        <RatingField
          label="Đánh giá chung"
          value={rating}
          onChange={setRating}
        />
        <div className="guide-feedback-rating-grid">
          {labels.map(([key, label]) => (
            <RatingField
              key={key}
              label={label}
              value={scores[key]}
              onChange={(next) =>
                setScores((current) => ({ ...current, [key]: next }))
              }
            />
          ))}
        </div>
        <label className="guide-feedback-comment">
          Nhận xét chuyến đi
          <textarea
            value={content}
            minLength={3}
            maxLength={1500}
            required
            rows={4}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Chia sẻ ngắn gọn về trải nghiệm thực tế của bạn"
          />
          <small>{content.length}/1500 ký tự</small>
        </label>
        {item.feedback?.adminResponse && (
          <div className="guide-feedback-response">
            <strong>Phản hồi từ bộ phận điều hành</strong>
            <p>{item.feedback.adminResponse}</p>
          </div>
        )}
        {error && (
          <p
            className="guide-feedback-error"
            role="alert"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            className="guide-feedback-success"
            role="status"
          >
            {notice}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
        >
          {busy
            ? "Đang lưu..."
            : item.feedback
              ? "Cập nhật đánh giá"
              : "Gửi đánh giá"}
        </button>
      </form>
    </article>
  );
}

export default function GuideFeedbackCenter() {
  const [items, setItems] = useState<EligibleTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const result = await api<Result>("/customer/guide-reviews");
    setItems(result.data?.items || []);
  }, []);

  useEffect(() => {
    void load()
      .catch((reason) =>
        setError(
          reason instanceof Error ? reason.message : "Không tải được đánh giá."
        )
      )
      .finally(() => setLoading(false));
  }, [load]);

  return (
    <section className="customer-account-card guide-feedback-center">
      <div className="customer-account-card-heading">
        <div>
          <h3>Đánh giá hướng dẫn viên</h3>
          <p>
            Chỉ các chuyến đã hoàn thành, thanh toán đủ và có phân công hướng
            dẫn viên mới xuất hiện tại đây.
          </p>
        </div>
      </div>
      {error && (
        <p
          className="guide-feedback-error"
          role="alert"
        >
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Đang tải chuyến đi đủ điều kiện...</p>
      ) : items.length === 0 ? (
        <p className="customer-account-empty">
          Chưa có chuyến đi nào đủ điều kiện đánh giá hướng dẫn viên.
        </p>
      ) : (
        <div className="guide-feedback-customer-list">
          {items.map((item) => (
            <FeedbackCard
              key={item.orderId + ":" + item.guidePartnerId}
              item={item}
              onSave={load}
            />
          ))}
        </div>
      )}
    </section>
  );
}
