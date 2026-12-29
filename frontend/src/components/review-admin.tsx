"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { PageData } from "@/types/api";
import type { Review } from "./customer-reviews";

interface CategoryOption {
  id: string;
  name: string;
  parent: string;
}

interface TourOption {
  id: string;
  name: string;
  category: string;
  deleted?: boolean;
}

interface ArticleOption {
  id: string;
  title: string;
  deleted?: boolean;
}

interface AdminReview extends Review {
  targetType: "tour" | "article";
  targetId: string;
  targetTitle: string;
  categoryId: string;
  verifiedPurchase?: boolean;
}

interface AdminReviewPage {
  reviews: AdminReview[];
  categories: CategoryOption[];
  tours: TourOption[];
  articles: ArticleOption[];
  total: number;
  page: number;
  pages: number;
}

function categoryOptions(categories: CategoryOption[]) {
  const result: { id: string; label: string }[] = [];
  const visited = new Set<string>();
  const visit = (parent: string, depth: number) => {
    for (const category of categories) {
      if (category.parent === parent && !visited.has(category.id)) {
        visited.add(category.id);
        result.push({
          id: category.id,
          label: `${"— ".repeat(depth)}${category.name}`
        });
        visit(category.id, depth + 1);
      }
    }
  };
  visit("", 0);
  for (const category of categories) {
    if (!visited.has(category.id)) {
      visited.add(category.id);
      result.push({ id: category.id, label: category.name });
    }
  }
  return result;
}

export default function ReviewAdmin({
  data,
  query
}: {
  data: PageData;
  query: string;
}) {
  const router = useRouter();
  const result = data as unknown as AdminReviewPage;
  const params = new URLSearchParams(query);
  const [type, setType] = useState(params.get("type") || "");
  const [category, setCategory] = useState(params.get("categoryId") || "");
  const [target, setTarget] = useState(params.get("targetId") || "");
  const [verification, setVerification] = useState(
    params.get("verification") || "all"
  );
  const categories = result.categories || [];
  const tours = result.tours || [];
  const articles = result.articles || [];
  const reviews = result.reviews || [];
  const categoryNames = new Map(categories.map((item) => [item.id, item.name]));
  const groups = new Map<string, Map<string, AdminReview[]>>();
  for (const review of reviews) {
    const group =
      review.targetType === "article"
        ? "Tin tức du lịch"
        : categoryNames.get(review.categoryId) || "Danh mục đã thay đổi";
    if (!groups.has(group)) {
      groups.set(group, new Map());
    }
    const targets = groups.get(group)!;
    const key = review.targetType + ":" + review.targetId;
    targets.set(key, [...(targets.get(key) || []), review]);
  }

  const navigate = (values: URLSearchParams) => {
    const search = values.toString();
    router.push(`/admin/review/list${search ? "?" + search : ""}`);
  };
  const filter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new URLSearchParams();
    if (type) values.set("type", type);
    if (type === "tour" && category) values.set("categoryId", category);
    if (type && target) values.set("targetId", target);
    if (verification !== "all") values.set("verification", verification);
    navigate(values);
  };
  const changePage = (page: number) => {
    const values = new URLSearchParams(query);
    values.set("page", String(page));
    navigate(values);
  };

  return (
    <section className="review-admin">
      <form
        className="review-admin-filters"
        onSubmit={filter}
      >
        <label>
          Loại phản hồi
          <select
            value={type}
            onChange={(event) => {
              const nextType = event.target.value;
              setType(nextType);
              setCategory("");
              setTarget("");
              if (nextType === "article") setVerification("all");
            }}
          >
            <option value="">Tất cả</option>
            <option value="tour">Đánh giá tour</option>
            <option value="article">Bình luận tin tức</option>
          </select>
        </label>
        {type === "tour" && (
          <label>
            Danh mục tour
            <select
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setTarget("");
              }}
            >
              <option value="">Tất cả danh mục</option>
              {categoryOptions(categories).map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                >
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {type && (
          <label>
            {type === "tour" ? "Tour" : "Bài viết"}
            <select
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            >
              <option value="">Tất cả</option>
              {type === "tour"
                ? tours
                    .filter((item) => !category || item.category === category)
                    .map((item) => (
                      <option
                        key={item.id}
                        value={item.id}
                      >
                        {item.name}
                        {item.deleted ? " (đã xóa)" : ""}
                      </option>
                    ))
                : articles.map((item) => (
                    <option
                      key={item.id}
                      value={item.id}
                    >
                      {item.title}
                      {item.deleted ? " (đã xóa)" : ""}
                    </option>
                  ))}
            </select>
          </label>
        )}
        <label>
          Nguồn đánh giá
          <select
            value={verification}
            onChange={(event) => setVerification(event.target.value)}
          >
            <option value="all">Tất cả</option>
            <option
              value="verified"
              disabled={type === "article"}
            >
              Đã xác thực khách mua
            </option>
            <option value="community">Cộng đồng</option>
          </select>
        </label>
        <button
          className="btn btn-primary"
          type="submit"
        >
          Lọc phản hồi
        </button>
        <button
          className="btn btn-outline"
          type="button"
          onClick={() => {
            setType("");
            setCategory("");
            setTarget("");
            setVerification("all");
            navigate(new URLSearchParams());
          }}
        >
          Xóa bộ lọc
        </button>
      </form>
      <p className="review-admin-note">
        Chỉ đọc · {result.total || 0} phản hồi. Nội dung do khách tự gửi.
      </p>
      {!reviews.length && <p>Chưa có phản hồi phù hợp.</p>}
      {[...groups.entries()].map(([group, targets]) => (
        <section
          className="review-admin-group"
          key={group}
        >
          <h2>{group}</h2>
          {[...targets.entries()].map(([key, items]) => (
            <div
              className="review-admin-target"
              key={key}
            >
              <h3>{items[0].targetTitle}</h3>
              {items.map((item) => (
                <article
                  className="review-admin-item"
                  key={item.id}
                >
                  <div className="review-meta">
                    <span className="review-author">
                      <strong>{item.authorName}</strong>
                      {item.verifiedPurchase && (
                        <span className="verified-review-badge">
                          Đã xác thực khách mua
                        </span>
                      )}
                    </span>
                    <time dateTime={item.createdAt}>
                      {new Intl.DateTimeFormat("vi-VN", {
                        dateStyle: "short",
                        timeZone: "Asia/Ho_Chi_Minh"
                      }).format(new Date(item.createdAt))}
                    </time>
                  </div>
                  {item.rating && (
                    <div className="review-rating">{item.rating} / 5 sao</div>
                  )}
                  <p>{item.content}</p>
                </article>
              ))}
            </div>
          ))}
        </section>
      ))}
      {(result.pages || 1) > 1 && (
        <nav
          className="reviews-actions"
          aria-label="Phân trang phản hồi"
        >
          <button
            disabled={result.page <= 1}
            onClick={() => changePage(result.page - 1)}
          >
            Trước
          </button>
          <span>
            {result.page} / {result.pages}
          </span>
          <button
            disabled={result.page >= result.pages}
            onClick={() => changePage(result.page + 1)}
          >
            Sau
          </button>
        </nav>
      )}
    </section>
  );
}
