"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import type { Article, PageData } from "@/types/api";
import RichTextEditor, { readRichTextEditors } from "./rich-text-editor";
import { articleDate } from "./home-news";

export function ArticleAdminList({
  data,
  remove
}: {
  data: PageData;
  remove: (id: string) => Promise<void>;
}) {
  const pages = data.pagination?.totalPage || 1;
  const router = useRouter();
  const [error, setError] = useState("");
  const initialize = async () => {
    try {
      await api("/admin/blog/initialize", { method: "POST", body: "{}" });
      router.refresh();
      window.location.reload();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể tạo bài viết mẫu."
      );
    }
  };
  return (
    <section className="panel article-admin-list">
      <div className="row between">
        <form action="/admin/blog/list">
          <input
            name="keyword"
            placeholder="Tìm theo tiêu đề"
            aria-label="Tìm bài viết"
          />
          <button
            className="btn btn-outline"
            type="submit"
          >
            Tìm
          </button>
        </form>
        <Link
          className="btn btn-primary"
          href="/admin/blog/create"
        >
          Thêm bài viết
        </Link>
      </div>
      {!data.articles?.length && (
        <div>
          <p>Chưa có bài viết phù hợp.</p>
          <button
            className="btn btn-outline"
            type="button"
            onClick={() => void initialize()}
          >
            Tạo bài viết mẫu
          </button>
        </div>
      )}
      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}
      {data.articles?.map((article) => (
        <article
          className="banner-admin-row"
          key={article.id}
        >
          <img
            src={article.image}
            alt={article.title}
          />
          <div>
            <strong>{article.title}</strong>
            <p>
              {article.status === "active" ? "Đã xuất bản" : "Tạm dừng"} ·{" "}
              {articleDate(article.createdAt)}
            </p>
          </div>
          <Link
            className="btn btn-outline"
            href={`/admin/blog/edit/${article.id}`}
          >
            Sửa
          </Link>
          <button
            className="btn btn-outline"
            type="button"
            onClick={() => {
              if (window.confirm("Xóa bài viết này?")) {
                void remove(article.id);
              }
            }}
          >
            Xóa
          </button>
        </article>
      ))}
      {pages > 1 && (
        <nav
          className="blog-pagination"
          aria-label="Phân trang"
        >
          {Array.from({ length: pages }, (_, index) => (
            <Link
              key={index}
              href={`/admin/blog/list?page=${index + 1}`}
            >
              {index + 1}
            </Link>
          ))}
        </nav>
      )}
    </section>
  );
}

export function ArticleForm({ article }: { article: Article | null }) {
  const router = useRouter();
  const [title, setTitle] = useState(article?.title || "");
  const [summary, setSummary] = useState(article?.summary || "");
  const [image, setImage] = useState(article?.image || "");
  const [content, setContent] = useState(article?.content || "");
  const [status, setStatus] = useState<"active" | "inactive">(
    article?.status || "inactive"
  );
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) {
      return;
    }
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    try {
      const editors = await readRichTextEditors(form);
      let cover = image;
      if (file) {
        if (
          file.size > 5 * 1024 * 1024 ||
          !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
            file.type
          )
        ) {
          throw new Error("Chọn ảnh JPG, PNG, WebP hoặc GIF tối đa 5 MB.");
        }
        const body = new FormData();
        body.append("file", file);
        const result = await api("/admin/upload/image", {
          method: "POST",
          body
        });
        cover = (result as unknown as { location?: string }).location || "";
      }
      const path = article
        ? `/admin/blog/edit/${article.id}`
        : "/admin/blog/create";
      await api(path, {
        method: article ? "PATCH" : "POST",
        body: JSON.stringify({
          title,
          summary,
          image: cover,
          content: editors.content || content,
          status
        })
      });
      router.push("/admin/blog/list");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể lưu bài viết."
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="panel article-admin-form"
      onSubmit={save}
    >
      <fieldset disabled={busy}>
        <label>
          Tiêu đề
          <input
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          Tóm tắt
          <textarea
            required
            maxLength={500}
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
          />
        </label>
        <label>
          Đường dẫn ảnh HTTPS hoặc ảnh trong dự án
          <input
            value={image}
            onChange={(event) => setImage(event.target.value)}
          />
        </label>
        <label>
          Hoặc tải ảnh đại diện
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(event) => setFile(event.target.files?.[0])}
          />
        </label>
        {image && (
          <img
            className="banner-admin-preview"
            src={image}
            alt="Ảnh đại diện"
          />
        )}
        <RichTextEditor
          label="Nội dung bài viết"
          name="content"
          value={content}
          onChange={setContent}
          disabled={busy}
        />
        <label>
          Trạng thái
          <select
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as "active" | "inactive")
            }
          >
            <option value="inactive">Bản nháp</option>
            <option value="active">Xuất bản</option>
          </select>
        </label>
        {error && (
          <p
            className="error"
            role="alert"
          >
            {error}
          </p>
        )}
        <div className="row">
          <button
            className="btn btn-primary"
            type="submit"
          >
            Lưu bài viết
          </button>
          <Link
            className="btn btn-outline"
            href="/admin/blog/list"
          >
            Quay lại
          </Link>
        </div>
      </fieldset>
    </form>
  );
}
