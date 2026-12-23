import Link from "next/link";
import type { Article } from "@/types/api";

export function articleDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(date);
}

export function ArticleCard({
  article,
  featured = false
}: {
  article: Article;
  featured?: boolean;
}) {
  return (
    <article className={featured ? "blog-item-2" : "blog-item"}>
      <Link href={`/blog/${article.slug}`}>
        <div className="inner-image">
          <img
            src={article.image}
            alt={article.title}
          />
        </div>
        <div className="inner-content">
          <div className="inner-date">{articleDate(article.createdAt)}</div>
          <h3 className="inner-title">{article.title}</h3>
          {featured && <div className="inner-desc">{article.summary}</div>}
        </div>
      </Link>
    </article>
  );
}

export default function HomeNews({ articles }: { articles: Article[] }) {
  if (!articles.length) {
    return null;
  }
  return (
    <section className="section-8">
      <div className="container">
        <h2 className="box-title">
          <Link href="/blog">Tin tức mới</Link>
        </h2>
        <div className="inner-wrap">
          {articles.map((article, index) => (
            <ArticleCard
              key={article.id}
              article={article}
              featured={index === 1}
            />
          ))}
        </div>
        <div
          className="inner-button"
          style={{ display: "flex", justifyContent: "center", marginTop: 24 }}
        >
          <Link
            className="button-outline"
            href="/blog"
          >
            Xem tất cả tin tức
          </Link>
        </div>
      </div>
    </section>
  );
}
