"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

export interface Review {
  id: string;
  authorName: string;
  content: string;
  rating: number | null;
  createdAt: string;
  updatedAt: string;
  verifiedPurchase?: boolean;
  canEdit?: boolean;
}

interface ReviewPage {
  reviews: Review[];
  total: number;
  page: number;
  pages: number;
  average: number;
  rated: number;
}

const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date(date));

export default function CustomerReviews({
  type,
  slug
}: {
  type: "tour" | "article";
  slug: string;
}) {
  const [data, setData] = useState<ReviewPage | null>(null);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [rating, setRating] = useState(type === "tour" ? 5 : 0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const result = await api<ReviewPage>(
        `/reviews/${type}/${encodeURIComponent(slug)}?page=${page}`,
        { signal }
      );
      if (!result.data) {
        throw new Error("Không nhận được dữ liệu đánh giá.");
      }
      setData(result.data);
      if (result.data.page !== page) {
        setPage(result.data.page);
      }
    },
    [type, slug, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch((error) => {
      if (!controller.signal.aborted) {
        setError(
          error instanceof Error ? error.message : "Không tải được nhận xét."
        );
      }
    });
    const refreshAfterVerifiedReview = () => {
      setPage(1);
      void load().catch((refreshError) => {
        setError(
          refreshError instanceof Error
            ? refreshError.message
            : "Không tải được nhận xét."
        );
      });
    };
    window.addEventListener(
      "customer-reviews-updated",
      refreshAfterVerifiedReview
    );
    return () => {
      controller.abort();
      window.removeEventListener(
        "customer-reviews-updated",
        refreshAfterVerifiedReview
      );
    };
  }, [load]);

  const reset = () => {
    setEditing(null);
    setName("");
    setContent("");
    setRating(type === "tour" ? 5 : 0);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(
        editing
          ? `/reviews/item/${editing}`
          : `/reviews/${type}/${encodeURIComponent(slug)}`,
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify({
            authorName: name,
            content,
            rating: rating || null
          })
        }
      );
      reset();
      if (page === 1 || editing) {
        await load();
      } else {
        setPage(1);
      }
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không lưu được nhận xét."
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("Bạn muốn xóa nhận xét của mình?")) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(`/reviews/item/${id}`, { method: "DELETE" });
      if (editing === id) {
        reset();
      }
      await load();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không xóa được nhận xét."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="customer-reviews"
      aria-labelledby="reviews-title"
    >
      <div className="reviews-heading">
        <div>
          <h2 id="reviews-title">
            {type === "tour" ? "Đánh giá của khách hàng" : "Bình luận bài viết"}
          </h2>
          <p>Chia sẻ trải nghiệm và tham khảo ý kiến từ cộng đồng.</p>
        </div>
        {data && data.rated > 0 && (
          <div className="reviews-score">
            <strong>{data.average.toFixed(1)} / 5</strong>
            <span>{data.rated} lượt đánh giá</span>
          </div>
        )}
      </div>
      <form
        className="reviews-form"
        onSubmit={submit}
      >
        <h3>{editing ? "Sửa nhận xét của bạn" : "Viết nhận xét"}</h3>
        <label>
          Tên hiển thị
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            minLength={2}
            maxLength={80}
            required
            placeholder="Nhập tên của bạn"
          />
        </label>
        {
          <fieldset className="reviews-stars">
            <legend>
              {type === "tour"
                ? "Mức đánh giá"
                : "Mức đánh giá (không bắt buộc)"}
            </legend>
            {[1, 2, 3, 4, 5].map((star) => (
              <label
                key={star}
                className={star <= rating ? "selected" : ""}
              >
                <input
                  type="radio"
                  name="rating"
                  aria-label={`${star} sao`}
                  checked={star === rating}
                  onChange={() => setRating(star)}
                />
                <span aria-label={`${star} sao`}>★</span>
              </label>
            ))}
            {type === "article" && rating > 0 && (
              <button
                type="button"
                onClick={() => setRating(0)}
              >
                Bỏ chọn sao
              </button>
            )}
          </fieldset>
        }
        <label>
          Nội dung
          <textarea
            aria-label="Nội dung"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            minLength={3}
            maxLength={2000}
            rows={4}
            required
            placeholder={
              type === "tour"
                ? "Bạn thấy hành trình thế nào?"
                : "Chia sẻ ý kiến về bài viết..."
            }
          />
        </label>
        <p className="reviews-hint">
          Tên do bạn nhập. Quyền sửa và xóa được lưu trên trình duyệt này.
        </p>
        <div className="reviews-actions">
          <button
            type="submit"
            disabled={busy}
          >
            {editing ? "Lưu thay đổi" : "Gửi nhận xét"}
          </button>
          {editing && (
            <button
              type="button"
              onClick={reset}
            >
              Hủy sửa
            </button>
          )}
        </div>
      </form>
      {error && (
        <p
          className="reviews-error"
          role="alert"
        >
          {error}
        </p>
      )}
      <h3 className="reviews-list-title">
        Nhận xét gần đây {data ? `(${data.total})` : ""}
      </h3>
      {!data && !error && <p>Đang tải nhận xét…</p>}
      {data?.total === 0 && (
        <p className="reviews-hint">
          Chưa có nhận xét. Hãy là người đầu tiên chia sẻ.
        </p>
      )}
      <div className="reviews-list">
        {data?.reviews.map((review) => (
          <article
            className="review-item"
            key={review.id}
          >
            <div className="review-meta">
              <span className="review-author">
                <strong>{review.authorName}</strong>
                {review.verifiedPurchase && (
                  <span className="verified-review-badge">
                    Đã xác thực khách mua
                  </span>
                )}
              </span>
              <time dateTime={review.createdAt}>
                {dateLabel(review.createdAt)}
              </time>
            </div>
            {review.rating && (
              <div
                className="review-rating"
                aria-label={`${review.rating} trên 5 sao`}
              >
                {"★".repeat(review.rating)}
                {"☆".repeat(5 - review.rating)}
              </div>
            )}
            <p>{review.content}</p>
            {review.canEdit && (
              <div className="review-controls">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEditing(review.id);
                    setName(review.authorName);
                    setContent(review.content);
                    setRating(review.rating || 0);
                    document
                      .getElementById("reviews-title")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  Sửa
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void remove(review.id)}
                >
                  Xóa
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
      {data && data.pages > 1 && (
        <nav
          className="reviews-actions"
          aria-label="Phân trang nhận xét"
        >
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Trước
          </button>
          <span>
            {page} / {data.pages}
          </span>
          <button
            type="button"
            disabled={page >= data.pages}
            onClick={() => setPage(page + 1)}
          >
            Sau
          </button>
        </nav>
      )}
    </section>
  );
}
