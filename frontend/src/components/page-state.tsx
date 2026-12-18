import Link from "next/link";

export default function PageState({
  title,
  description,
  href = "/",
  label = "Về trang chủ"
}: {
  title: string;
  description: string;
  href?: string;
  label?: string;
}) {
  return (
    <section className="panel empty-state">
      {title.includes("không tồn tại") ? (
        <img
          className="inner-image"
          style={{ width: 280, maxWidth: "100%" }}
          src="/admin/assets/images/error-404.svg"
          alt=""
        />
      ) : (
        <i className="fa-solid fa-lock" />
      )}
      <h1>{title}</h1>
      <p>{description}</p>
      <Link
        className="btn btn-primary"
        href={href}
      >
        {label}
      </Link>
    </section>
  );
}
