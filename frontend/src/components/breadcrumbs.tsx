import Link from "next/link";
import type { Entity } from "@/types/api";
export default function Breadcrumbs({ items = [] }: { items?: Entity[] }) {
  const last = items.at(-1);
  if (!last) {
    return null;
  }
  return (
    <div className="box-breadcrumb">
      <div className="inner-image">
        <img
          src={last.avatar || "/assets/images/background-1.jpg"}
          alt={last.name}
        />
      </div>
      <div className="inner-content">
        <div className="container">
          <h1 className="inner-title">{last.name}</h1>
          <nav
            className="inner-links"
            aria-label="Đường dẫn"
          >
            <ul>
              <li>
                <Link href="/">Trang Chủ</Link>
                <i className="fa-solid fa-angles-right" />
              </li>
              {items.map((item, index) => (
                <li key={item.id}>
                  {index === items.length - 1 ? (
                    <span aria-current="page">{item.name}</span>
                  ) : (
                    <Link href={`/category/${item.slug}`}>{item.name}</Link>
                  )}
                  <i className="fa-solid fa-angles-right" />
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </div>
  );
}
