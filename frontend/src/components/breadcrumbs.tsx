import Link from "next/link";
import type { Entity } from "@/types/api";

export default function Breadcrumbs({ items = [] }: { items?: Entity[] }) {
  return <nav className="breadcrumbs" aria-label="Đường dẫn"><Link href="/">Trang chủ</Link>{items.map((item, index) => <span key={item.id || index}> / {index === items.length - 1 ? <span aria-current="page">{item.name}</span> : <Link href={`/category/${item.slug}`}>{item.name}</Link>}</span>)}</nav>;
}
