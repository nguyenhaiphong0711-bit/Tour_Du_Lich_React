import Link from "next/link";
import { notFound } from "next/navigation";
import { serverApi, ServerApiError } from "@/lib/api-server";
import CustomerReviews from "@/components/customer-reviews";
import { articleDate } from "@/components/home-news";

export const dynamic = "force-dynamic";

export default async function ArticleDetail({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let article;
  try {
    article = (await serverApi(`/blog/${encodeURIComponent(slug)}`)).data
      ?.article;
  } catch (error) {
    if (error instanceof ServerApiError && error.status === 404) {
      notFound();
    }
    throw error;
  }
  if (!article) {
    notFound();
  }
  return (
    <main className="blog-detail">
      <article className="container">
        <Link href="/blog">← Tin tức du lịch</Link>
        <h1>{article.title}</h1>
        <p className="blog-date">{articleDate(article.createdAt)}</p>
        <p className="blog-summary">{article.summary}</p>
        <img
          className="blog-cover"
          src={article.image}
          alt={article.title}
        />
        <div
          className="html blog-body"
          dangerouslySetInnerHTML={{ __html: article.content || "" }}
        />
        <CustomerReviews
          type="article"
          slug={slug}
        />
        <Link href="/blog">Xem thêm tin tức</Link>
      </article>
    </main>
  );
}
