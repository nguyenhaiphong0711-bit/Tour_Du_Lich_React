"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, api } from "@/lib/api-client";

interface VerifiedReview {
  id: string;
  content: string;
  rating: number;
  createdAt: string;
  updatedAt: string;
}

interface EligibleOrder {
  id: string;
  code: string;
  departureDate: string | null;
  review: VerifiedReview | null;
}

interface Eligibility {
  authorName: string;
  orders: EligibleOrder[];
}

const dateLabel = (date: string | null) => {
  if (!date) return "Ngày khởi hành không có sẵn";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date(date));
};

export default function VerifiedTourReviews({ slug }: { slug: string }) {
  const [orders, setOrders] = useState<EligibleOrder[]>([]);
  const [authorName, setAuthorName] = useState("Khách hàng");
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [content, setContent] = useState("");
  const [rating, setRating] = useState(5);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const result = await api<Eligibility>(
      `/customer/reviews/${encodeURIComponent(slug)}/eligibility`
    );
    if (!result.data) {
      throw new Error("Không nhận được danh sách đơn đủ điều kiện.");
    }
    setAuthorName(result.data.authorName);
    setOrders(result.data.orders);
    setSelectedOrderId((current) =>
      result.data!.orders.some((order) => order.id === current)
        ? current
        : (result.data!.orders[0]?.id ?? "")
    );
    setSignedOut(false);
  }, [slug]);

  useEffect(() => {
    let mounted = true;
    void load()
      .catch((loadError) => {
        if (!mounted) return;
        if (loadError instanceof ApiError && loadError.status === 401) {
          setSignedOut(true);
        } else {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Không tải được đơn đủ điều kiện."
          );
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [load]);

  const selectedOrder = orders.find((order) => order.id === selectedOrderId);
  useEffect(() => {
    setContent(selectedOrder?.review?.content || "");
    setRating(selectedOrder?.review?.rating || 5);
  }, [
    selectedOrderId,
    selectedOrder?.review?.content,
    selectedOrder?.review?.rating
  ]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedOrder) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(
        selectedOrder.review
          ? `/customer/reviews/${selectedOrder.review.id}`
          : `/customer/reviews/${encodeURIComponent(slug)}`,
        {
          method: selectedOrder.review ? "PATCH" : "POST",
          body: JSON.stringify({
            ...(selectedOrder.review ? {} : { orderId: selectedOrder.id }),
            content,
            rating
          })
        }
      );
      window.dispatchEvent(new Event("customer-reviews-updated"));
      setNotice(
        selectedOrder.review
          ? "Đã cập nhật đánh giá xác thực."
          : "Đã gửi đánh giá xác thực cho tour."
      );
      await load();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Không lưu được đánh giá."
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!selectedOrder?.review) return;
    if (!window.confirm("Bạn muốn xóa đánh giá xác thực này?")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/customer/reviews/${selectedOrder.review.id}`, {
        method: "DELETE"
      });
      window.dispatchEvent(new Event("customer-reviews-updated"));
      setNotice("Đã xóa đánh giá xác thực.");
      await load();
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : "Không xóa được đánh giá."
      );
    } finally {
      setBusy(false);
    }
  };

  const returnTo = encodeURIComponent(`/tour/${slug}#verified-reviews-title`);

  return (
    <section
      className="customer-reviews verified-reviews"
      aria-labelledby="verified-reviews-title"
    >
      <div className="reviews-heading">
        <div>
          <h2 id="verified-reviews-title">Đánh giá xác thực khách mua</h2>
          <p>
            Chỉ đơn tour đã hoàn thành và thanh toán đủ mới được gửi đánh giá
            xác thực.
          </p>
        </div>
        <span className="verified-review-badge">Gắn với đơn tour</span>
      </div>
      {loading && <p>Đang kiểm tra đơn hàng…</p>}
      {!loading && signedOut && (
        <p className="reviews-hint">
          <Link href={`/account?mode=signin&returnTo=${returnTo}`}>
            Đăng nhập
          </Link>{" "}
          để kiểm tra đơn hàng và gửi đánh giá xác thực.
        </p>
      )}
      {!loading && !signedOut && orders.length === 0 && (
        <p className="reviews-hint">
          Tài khoản chưa có đơn tour này ở trạng thái hoàn thành và đã thanh
          toán đủ. Bạn vẫn có thể chia sẻ trải nghiệm trong phần đánh giá cộng
          đồng bên dưới.
        </p>
      )}
      {!loading && selectedOrder && (
        <form
          className="reviews-form"
          onSubmit={submit}
        >
          <label>
            Đơn hàng đủ điều kiện
            <select
              value={selectedOrderId}
              onChange={(event) => {
                setSelectedOrderId(event.target.value);
                setError("");
                setNotice("");
              }}
            >
              {orders.map((order) => (
                <option
                  key={order.id}
                  value={order.id}
                >
                  {order.code} · {dateLabel(order.departureDate)}
                  {order.review ? " · Đã đánh giá" : ""}
                </option>
              ))}
            </select>
          </label>
          <p className="reviews-hint">Tên hiển thị: {authorName}</p>
          <fieldset className="reviews-stars">
            <legend>Mức đánh giá</legend>
            {[1, 2, 3, 4, 5].map((star) => (
              <label
                key={star}
                className={star <= rating ? "selected" : ""}
              >
                <input
                  type="radio"
                  name="verified-rating"
                  aria-label={`${star} sao`}
                  checked={star === rating}
                  onChange={() => setRating(star)}
                />
                <span aria-label={`${star} sao`}>★</span>
              </label>
            ))}
          </fieldset>
          <label>
            Nội dung
            <textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              minLength={3}
              maxLength={2000}
              rows={4}
              required
              placeholder="Chia sẻ trải nghiệm thực tế của bạn về tour..."
            />
          </label>
          <div className="reviews-actions">
            <button
              type="submit"
              disabled={busy}
            >
              {selectedOrder.review ? "Lưu đánh giá" : "Gửi đánh giá xác thực"}
            </button>
            {selectedOrder.review && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void remove()}
              >
                Xóa đánh giá
              </button>
            )}
          </div>
        </form>
      )}
      {error && (
        <p
          className="reviews-error"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="reviews-hint"
          role="status"
        >
          {notice}
        </p>
      )}
    </section>
  );
}
