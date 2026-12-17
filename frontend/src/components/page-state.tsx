import Link from "next/link";

export default function PageState({ title, description, href = "/", label = "Về trang chủ" }: { title: string; description: string; href?: string; label?: string }) {
  return <section className="panel empty-state"><h1>{title}</h1><p>{description}</p><Link className="button" href={href}>{label}</Link></section>;
}
