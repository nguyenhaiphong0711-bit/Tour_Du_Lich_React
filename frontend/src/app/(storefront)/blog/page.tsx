import Link from "next/link";
import { serverApi } from "@/lib/api-server";
import { ArticleCard } from "@/components/home-news";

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
  return (
    <main className="section-8 blog-page">
      <div className="container">
        <h1 className="box-title">Tin tức du lịch</h1>
        <div className="inner-wrap">
          {data.articles?.map((article) => (
            <ArticleCard
              key={article.id}
              article={article}
            />
          ))}
        </div>
        {!data.articles?.length && <p>Chưa có bài viết được xuất bản.</p>}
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
