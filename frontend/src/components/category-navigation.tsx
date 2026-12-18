import Link from "next/link";
import type { Entity } from "@/types/api";

export default function CategoryNavigation({
  categories
}: {
  categories: Entity[];
}) {
  return (
    <ul className="category-navigation">
      {categories.map((category) => (
        <li key={category.id}>
          <Link href={`/category/${category.slug}`}>{category.name}</Link>
          {!!category.children?.length && (
            <details>
              <summary>Danh mục con của {category.name}</summary>
              <CategoryNavigation categories={category.children} />
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
