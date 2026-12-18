"use client";
import { useRouter, useSearchParams } from "next/navigation";
import type { PageData } from "@/types/api";

export default function AdminPagination({
  path,
  pagination,
  listCount
}: {
  path: string;
  pagination: PageData["pagination"];
  listCount: number;
}) {
  const router = useRouter();
  const search = useSearchParams();
  if (!pagination) {
    return null;
  }
  const total = Number(pagination?.totalRecord || 0);
  const totalPage = Math.max(1, Number(pagination?.totalPage || 1));
  const page = Number(pagination?.page || 1);
  const skip = Number(
    pagination?.skip ?? (page - 1) * Number(pagination?.limit || 12)
  );
  return (
    <div className="section-7">
      <span className="inner-label">
        Hiển thị {total ? skip + 1 : 0}–{skip + listCount} / {total} bản ghi
      </span>
      {totalPage > 1 && (
        <select
          className="inner-pagination"
          aria-label="Chọn trang"
          value={page}
          onChange={(event) => {
            const query = new URLSearchParams(search);
            query.set("page", event.target.value);
            router.push(`/admin/${path}?${query}`, { scroll: false });
          }}
        >
          {Array.from({ length: totalPage }, (_, index) => (
            <option
              value={index + 1}
              key={index}
            >
              Trang {index + 1} / {totalPage}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
