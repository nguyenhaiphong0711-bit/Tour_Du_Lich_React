"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import type { Banner, PageData } from "@/types/api";

const emptyBanner = (): Omit<Banner, "id"> => ({
  title: "",
  placement: "horizontal",
  image: "",
  source: "tour",
  sourceId: "",
  imageIndex: 0,
  target: "tour",
  targetId: "",
  href: "",
  position: 0,
  status: "inactive"
});

export default function BannerManager({
  data,
  refresh
}: {
  data: PageData;
  refresh: (message?: string) => void;
}) {
  const [editing, setEditing] = useState("");
  const [form, setForm] = useState(emptyBanner);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File>();
  const tours = data.bannerTours || [];
  const categories = data.bannerCategories || [];
  const articles = data.bannerArticles || [];
  const sourceItems =
    form.source === "tour"
      ? tours
      : form.source === "article"
        ? articles.map((item) => ({
            id: item.id,
            name: item.title,
            avatar: item.image
          }))
        : categories;
  const sourceItem = sourceItems.find((item) => item.id === form.sourceId);
  const sourceImages = sourceItem
    ? [
        sourceItem.avatar || "",
        ...("images" in sourceItem && Array.isArray(sourceItem.images)
          ? sourceItem.images
          : [])
      ]
    : [];
  const targetItems =
    form.target === "tour"
      ? tours
      : form.target === "article"
        ? articles.map((item) => ({
            id: item.id,
            name: item.title,
            status: item.status
          }))
        : categories;
  const update = (value: Partial<Omit<Banner, "id">>) => {
    setForm((previous) => ({ ...previous, ...value }));
  };
  const reset = () => {
    setEditing("");
    setForm(emptyBanner());
    setFile(undefined);
    setError("");
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      let image = form.image;
      if (form.source === "upload" && file) {
        const body = new FormData();
        body.append("file", file);
        const result = await api("/admin/upload/image", {
          method: "POST",
          body
        });
        image = String(
          (result as unknown as { location?: string }).location || ""
        );
      }
      const path = editing
        ? `/admin/banner/edit/${editing}`
        : "/admin/banner/create";
      const result = await api(path, {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify({ ...form, image })
      });
      reset();
      refresh(result.message);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể lưu banner."
      );
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    if (!window.confirm("Xóa banner này?")) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await api(`/admin/banner/delete/${id}`, {
        method: "PATCH",
        body: "{}"
      });
      if (editing === id) {
        reset();
      }
      refresh(result.message);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể xóa banner."
      );
    } finally {
      setBusy(false);
    }
  };
  const initialize = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await api("/admin/banner/initialize", {
        method: "POST",
        body: "{}"
      });
      refresh(result.message);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể tạo banner ban đầu."
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="banner-admin">
      <section className="panel banner-admin-form">
        <h2>{editing ? "Chỉnh sửa banner" : "Tạo banner"}</h2>
        <form onSubmit={save}>
          <fieldset disabled={busy}>
            <label>
              Tên banner
              <input
                required
                maxLength={120}
                value={form.title}
                onChange={(event) => update({ title: event.target.value })}
              />
            </label>
            <label>
              Vị trí
              <select
                value={form.placement}
                onChange={(event) =>
                  update({
                    placement: event.target.value as Banner["placement"]
                  })
                }
              >
                <option value="horizontal">Băng ngang dưới header</option>
                <option value="vertical">Thanh dọc bên trái</option>
                <option value="news-left">Trang tin · Dọc bên trái</option>
                <option value="news-right">Trang tin · Dọc bên phải</option>
              </select>
            </label>
            <label>
              Nguồn ảnh
              <select
                value={form.source}
                onChange={(event) => {
                  setFile(undefined);
                  update({
                    source: event.target.value as Banner["source"],
                    sourceId: "",
                    imageIndex: 0,
                    image: ""
                  });
                }}
              >
                <option value="tour">Ảnh tour có sẵn</option>
                <option value="category">Ảnh danh mục có sẵn</option>
                <option value="article">Ảnh bài viết có sẵn</option>
                <option value="upload">Ảnh quảng cáo tải lên</option>
              </select>
            </label>
            {form.source !== "upload" ? (
              <>
                <label>
                  Chọn nguồn
                  <select
                    required
                    value={form.sourceId}
                    onChange={(event) =>
                      update({ sourceId: event.target.value, imageIndex: 0 })
                    }
                  >
                    <option value="">Chọn nguồn ảnh</option>
                    {sourceItems.map((item) => (
                      <option
                        key={item.id}
                        value={item.id}
                      >
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                {!!sourceImages.length && (
                  <label>
                    Ảnh trong nguồn
                    <select
                      value={form.imageIndex}
                      onChange={(event) =>
                        update({ imageIndex: Number(event.target.value) })
                      }
                    >
                      {sourceImages.map(
                        (image, index) =>
                          image && (
                            <option
                              key={index}
                              value={index}
                            >
                              {index === 0
                                ? "Ảnh đại diện"
                                : `Ảnh thư viện ${index}`}
                            </option>
                          )
                      )}
                    </select>
                  </label>
                )}
                {sourceImages[form.imageIndex] && (
                  <img
                    className="banner-admin-preview"
                    src={sourceImages[form.imageIndex]}
                    alt="Xem trước banner"
                  />
                )}
              </>
            ) : (
              <label>
                Tải ảnh JPG, PNG, WebP hoặc GIF (tối đa 5 MB)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  required={!form.image && !file}
                  onChange={(event) => setFile(event.target.files?.[0])}
                />
                {form.image && !file && (
                  <img
                    className="banner-admin-preview"
                    src={form.image}
                    alt="Ảnh hiện tại"
                  />
                )}
              </label>
            )}
            <label>
              Khi bấm banner
              <select
                value={form.target}
                onChange={(event) =>
                  update({
                    target: event.target.value as Banner["target"],
                    targetId: "",
                    href:
                      event.target.value === "promotion"
                        ? "/search?promotion=1"
                        : ""
                  })
                }
              >
                <option value="tour">Mở tour</option>
                <option value="category">Mở danh mục</option>
                <option value="article">Mở bài viết</option>
                <option value="promotion">Mở trang ưu đãi trong website</option>
              </select>
            </label>
            {form.target === "promotion" ? (
              <label>
                Đường dẫn nội bộ (mặc định là tour giảm giá)
                <input
                  required
                  placeholder="/search?promotion=1"
                  value={form.href}
                  onChange={(event) => update({ href: event.target.value })}
                />
              </label>
            ) : (
              <label>
                Nội dung đích
                <select
                  required
                  value={form.targetId}
                  onChange={(event) => update({ targetId: event.target.value })}
                >
                  <option value="">Chọn đích</option>
                  {targetItems
                    .filter((item) => item.status === "active")
                    .map((item) => (
                      <option
                        key={item.id}
                        value={item.id}
                      >
                        {item.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <label>
              Thứ tự
              <input
                type="number"
                min={0}
                required
                value={form.position}
                onChange={(event) =>
                  update({ position: Number(event.target.value) })
                }
              />
            </label>
            <label>
              Trạng thái
              <select
                value={form.status}
                onChange={(event) =>
                  update({ status: event.target.value as Banner["status"] })
                }
              >
                <option value="inactive">Tạm dừng</option>
                <option value="active">Hoạt động</option>
              </select>
            </label>
            <div className="row">
              <button
                className="btn btn-primary"
                type="submit"
              >
                Lưu banner
              </button>
              {editing && (
                <button
                  className="btn btn-outline"
                  type="button"
                  onClick={reset}
                >
                  Hủy chỉnh sửa
                </button>
              )}
            </div>
          </fieldset>
        </form>
      </section>
      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}
      <section className="panel banner-admin-list">
        <h2>Danh sách banner</h2>
        {!data.bannerList?.length && (
          <div>
            <p>Chưa có banner. Tạo bằng biểu mẫu hoặc dùng ảnh tour hiện có.</p>
            <button
              className="btn btn-outline"
              type="button"
              disabled={busy}
              onClick={() => void initialize()}
            >
              Tạo banner từ tour hiện có
            </button>
          </div>
        )}
        {data.bannerList?.map((item) => (
          <article
            className="banner-admin-row"
            key={item.id}
          >
            <img
              src={item.image}
              alt={item.title}
            />
            <div>
              <strong>{item.title}</strong>
              <p>
                {item.placement === "news-left"
                  ? "Trang tin · Trái"
                  : item.placement === "news-right"
                    ? "Trang tin · Phải"
                    : item.placement === "vertical"
                      ? "Thanh dọc"
                      : "Băng ngang"}{" "}
                · {item.status === "active" ? "Hoạt động" : "Tạm dừng"} · Thứ tự{" "}
                {item.position}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(item.id);
                setForm(item);
                setFile(undefined);
                setError("");
              }}
            >
              Sửa
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void remove(item.id)}
            >
              Xóa
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}
