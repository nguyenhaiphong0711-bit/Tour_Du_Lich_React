"use client";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { PageData } from "@/types/api";
import Icon from "./icon";

export default function AdminFilters({
  path,
  resource,
  data,
  children
}: {
  path: string;
  resource: string;
  data: PageData;
  children?: ReactNode;
}) {
  const router = useRouter();
  const search = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  const [keyword, setKeyword] = useState(search.get("keyword") || "");
  const [start, setStart] = useState(search.get("startDate") || "");
  const [end, setEnd] = useState(search.get("endDate") || "");
  const catalog =
    !path.endsWith("trash") && ["tour", "category"].includes(resource);
  const orders = ["order", "phone-order"].includes(resource);
  const accounts = resource === "setting/account-admin";
  const advanced =
    !path.endsWith("trash") &&
    ["tour", "order", "phone-order"].includes(resource);
  const authors = (data.accountAdminList || []) as {
    id: string;
    fullName: string;
  }[];
  const navigate = () => {
    if (!form.current) {
      return;
    }
    const query = new URLSearchParams(search);
    for (const [name, value] of new FormData(form.current)) {
      if (String(value).trim()) {
        query.set(name, String(value).trim());
      } else {
        query.delete(name);
      }
    }
    query.delete("page");
    router.push(`/admin/${path}${query.size ? `?${query}` : ""}`, {
      scroll: false
    });
  };
  useEffect(() => {
    if (keyword === (search.get("keyword") || "")) {
      return;
    }
    const timer = setTimeout(() => form.current?.requestSubmit(), 450);
    return () => clearTimeout(timer);
  }, [keyword, search]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    navigate();
  };
  const placeholder =
    resource === "tour"
      ? path.endsWith("trash")
        ? "Tìm kiếm tour đã xóa"
        : "Tìm theo tên tour..."
      : resource === "category"
        ? "Tìm tên danh mục..."
        : orders
          ? "Mã đơn, tên hoặc số điện thoại..."
          : resource === "contact"
            ? "Tìm email nhận tin"
            : resource === "user"
              ? "Tìm tên, email hoặc số điện thoại"
              : "Tìm kiếm...";
  const searchInput = (
    <>
      <Icon
        name="search"
        size={18}
      />
      <input
        type="search"
        name="keyword"
        aria-label="Từ khóa"
        placeholder={placeholder}
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
      />
    </>
  );
  const reset = () => router.push(`/admin/${path}`, { scroll: false });
  if (path.endsWith("trash")) {
    return (
      <div className="section-5">
        <div className="inner-wrap">
          {children}
          <form
            ref={form}
            className="inner-search"
            onSubmit={submit}
            role="search"
          >
            {searchInput}
          </form>
        </div>
      </div>
    );
  }
  if (resource === "coupon") {
    return null;
  }
  if (!["tour", "category", "order", "phone-order"].includes(resource)) {
    const canCreate =
      ["setting/account-admin", "setting/role"].includes(resource) &&
      data.permissions?.includes("setting-manage");
    return (
      <form
        ref={form}
        onSubmit={submit}
        role="search"
      >
        {accounts && (
          <div className="section-4">
            <div className="inner-wrap">
              <div className="inner-item">
                <select
                  name="status"
                  aria-label="Trạng thái"
                  defaultValue={search.get("status") || ""}
                  onChange={navigate}
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="initial">Chờ kích hoạt</option>
                  <option value="active">Hoạt động</option>
                  <option value="inactive">Tạm dừng</option>
                </select>
              </div>
              <button
                type="button"
                className="inner-item inner-reset"
                onClick={reset}
              >
                Xóa bộ lọc
              </button>
            </div>
          </div>
        )}
        <div className="section-5">
          <div className="inner-wrap">
            <div className="inner-search">{searchInput}</div>
            {canCreate && (
              <div className="inner-button-create">
                <Link href={`/admin/${resource}/create`}>
                  + {resource === "setting/role" ? "Tạo nhóm quyền" : "Tạo mới"}
                </Link>
              </div>
            )}
          </div>
        </div>
      </form>
    );
  }
  return (
    <form
      ref={form}
      className="table-toolbar"
      onSubmit={submit}
      role="search"
    >
      <div className="inner-search">
        <Icon
          name="search"
          size={18}
        />
        <input
          type="search"
          name="keyword"
          aria-label="Từ khóa"
          placeholder={placeholder}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
      </div>
      <div className="toolbar-filters">
        {(catalog || orders || accounts) && (
          <select
            aria-label="Trạng thái"
            name="status"
            defaultValue={search.get("status") || ""}
            onChange={navigate}
          >
            <option value="">Tất cả trạng thái</option>
            {accounts && <option value="initial">Chờ kích hoạt</option>}
            {orders ? (
              <>
                <option value="initial">Chờ xử lý</option>
                <option value="done">Hoàn thành</option>
                <option value="cancel">Đã hủy</option>
              </>
            ) : (
              <>
                <option value="active">Hoạt động</option>
                <option value="inactive">Tạm dừng</option>
              </>
            )}
          </select>
        )}
        {catalog && resource === "tour" && (
          <select
            aria-label="Danh mục"
            name="category"
            defaultValue={search.get("category") || ""}
            onChange={navigate}
          >
            <option value="">Tất cả danh mục</option>
            {data.categoryList?.map((category) => (
              <option
                key={category.id}
                value={category.id}
              >
                {category.name}
              </option>
            ))}
          </select>
        )}
        {advanced && (
          <details className="filter-more">
            <summary className="btn btn-outline">
              <Icon
                name="filter"
                size={16}
              />
              Bộ lọc
            </summary>
            <div className="filter-popover">
              {catalog && (
                <label>
                  Người tạo
                  <select
                    aria-label="Người tạo"
                    name="createdBy"
                    defaultValue={search.get("createdBy") || ""}
                  >
                    <option value="">Tất cả người tạo</option>
                    {authors.map((author) => (
                      <option
                        key={author.id}
                        value={author.id}
                      >
                        {author.fullName}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {orders && (
                <>
                  <label>
                    Thanh toán
                    <select
                      aria-label="Thanh toán"
                      name="paymentStatus"
                      defaultValue={search.get("paymentStatus") || ""}
                    >
                      <option value="">Tất cả</option>
                      <option value="unpaid">Chưa thanh toán</option>
                      <option value="paid">Đã thanh toán</option>
                    </select>
                  </label>
                  <label>
                    Phương thức
                    <select
                      aria-label="Phương thức"
                      name="paymentMethod"
                      defaultValue={search.get("paymentMethod") || ""}
                    >
                      <option value="">Tất cả</option>
                      <option value="money">Tiền mặt</option>
                      <option value="bank">Chuyển khoản</option>
                      <option value="vnpay">VNPay</option>
                      <option value="zalopay">ZaloPay</option>
                      <option value="momo">MoMo (đơn cũ)</option>
                    </select>
                  </label>
                  <label>
                    Đối soát
                    <select
                      aria-label="Đối soát"
                      name="paymentReview"
                      defaultValue={search.get("paymentReview") || ""}
                    >
                      <option value="">Tất cả</option>
                      <option value="true">Cần đối soát</option>
                    </select>
                  </label>
                </>
              )}
              <label>
                Ngày tạo từ
                <input
                  name="startDate"
                  type="date"
                  value={start}
                  max={end || undefined}
                  onChange={(event) => setStart(event.target.value)}
                />
              </label>
              <label>
                Ngày tạo đến
                <input
                  name="endDate"
                  type="date"
                  value={end}
                  min={start || undefined}
                  onChange={(event) => setEnd(event.target.value)}
                />
              </label>
              <button
                className="btn btn-primary"
                type="submit"
              >
                Áp dụng bộ lọc
              </button>
            </div>
          </details>
        )}
        <button
          className="filter-reset"
          type="button"
          title="Xóa bộ lọc"
          aria-label="Xóa bộ lọc"
          onClick={() => router.push(`/admin/${path}`, { scroll: false })}
        >
          <Icon
            name="refresh"
            size={17}
          />
        </button>
      </div>
    </form>
  );
}
