import Link from "next/link";
import { serverApi } from "@/lib/api-server";
import { articleDate } from "@/components/home-news";

export const dynamic = "force-dynamic";

export default async function Blog({
  searchParams
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = /^\d+$/.test(params.page || "") ? params.page : "1";
  const data = (await serverApi(`/blog?page=${page}`)).data || {};
  const current = data.pagination?.page || 1;
  const total = data.pagination?.totalPage || 1;
  const articles = data.articles || [];
  const lead = current === 1 ? articles[0] : undefined;
  const latest = lead ? articles.slice(1, 5) : [];
  const remaining = lead ? articles.slice(5) : articles;
  return (
    <main className="travel-news">
      <div className="container">
        <header className="travel-news-header">
          <h1>Tin tức du lịch</h1>
          <p>Điểm đến, kinh nghiệm và những gợi ý cho hành trình của bạn.</p>
        </header>
        {lead && (
          <section
            className={`travel-news-top${latest.length ? "" : " travel-news-single"}`}
            aria-label="Tin nổi bật"
          >
            <article className="travel-news-lead">
              <Link href={`/blog/${lead.slug}`}>
                <img
                  src={lead.image}
                  alt={lead.title}
                />
                <h2>{lead.title}</h2>
              </Link>
              <p>{lead.summary}</p>
              <time dateTime={lead.createdAt}>
                {articleDate(lead.createdAt)}
              </time>
            </article>
            {!!latest.length && (
              <aside className="travel-news-latest">
                <h2>Đọc tiếp</h2>
                {latest.map((article) => (
                  <article key={article.id}>
                    <Link href={`/blog/${article.slug}`}>
                      <img
                        src={article.image}
                        alt=""
                      />
                      <span>{article.title}</span>
                    </Link>
                    <time dateTime={article.createdAt}>
                      {articleDate(article.createdAt)}
                    </time>
                  </article>
                ))}
              </aside>
            )}
          </section>
        )}
        {!!remaining.length && (
          <section className="travel-news-list">
            <h2>{lead ? "Bài viết mới" : "Bài viết du lịch"}</h2>
            {remaining.map((article) => (
              <article key={article.id}>
                <Link href={`/blog/${article.slug}`}>
                  <img
                    src={article.image}
                    alt={article.title}
                  />
                </Link>
                <div>
                  <h3>
                    <Link href={`/blog/${article.slug}`}>{article.title}</Link>
                  </h3>
                  <p>{article.summary}</p>
                  <time dateTime={article.createdAt}>
                    {articleDate(article.createdAt)}
                  </time>
                </div>
              </article>
            ))}
          </section>
        )}
        {!articles.length && <p>Chưa có bài viết được xuất bản.</p>}
        {total > 1 && (
          <nav
            className="blog-pagination"
            aria-label="Phân trang tin tức"
          >
            {Array.from({ length: total }, (_, index) => (
              <Link
                key={index}
                href={`/blog?page=${index + 1}`}
                aria-current={current === index + 1 ? "page" : undefined}
              >
                {index + 1}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </main>
  );
}
