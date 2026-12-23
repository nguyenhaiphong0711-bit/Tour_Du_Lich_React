"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { Entity } from "@/types/api";

const explore = [
  { href: "/", label: "Trang chủ", icon: "fa-house" },
  { href: "/search", label: "Tìm kiếm tour", icon: "fa-magnifying-glass" },
  { href: "/blog", label: "Tin tức du lịch", icon: "fa-newspaper" }
];

const planning = [
  { href: "/cart", label: "Giỏ hàng", icon: "fa-cart-shopping" },
  { href: "/saved", label: "Tour yêu thích", icon: "fa-heart" },
  { href: "/compare", label: "So sánh tour", icon: "fa-scale-balanced" },
  { href: "/account", label: "Tài khoản và đơn hàng", icon: "fa-user" },
  { href: "/#lien-he", label: "Liên hệ và hỗ trợ", icon: "fa-headset" }
];

function CategoryLinks({
  items,
  pathname,
  onNavigate
}: {
  items: Entity[];
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <ul className="store-index-categories">
      {items.map((item) => (
        <li key={item.id}>
          {item.children?.length ? (
            <details open={pathname === "/category/" + item.slug || undefined}>
              <summary>{item.name}</summary>
              {item.slug && (
                <Link
                  href={"/category/" + item.slug}
                  onClick={onNavigate}
                >
                  Xem tất cả {item.name}
                </Link>
              )}
              <CategoryLinks
                items={item.children}
                pathname={pathname}
                onNavigate={onNavigate}
              />
            </details>
          ) : item.slug ? (
            <Link
              href={"/category/" + item.slug}
              aria-current={
                pathname === "/category/" + item.slug ? "page" : undefined
              }
              onClick={onNavigate}
            >
              {item.name}
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export default function StorefrontIndex({
  categories
}: {
  categories: Entity[];
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = () => setMobileOpen(false);

  const links = (items: typeof explore) => (
    <ul className="store-index-links">
      {items.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-current={pathname === item.href ? "page" : undefined}
            onClick={close}
          >
            <i
              className={`fa-solid ${item.icon}`}
              aria-hidden="true"
            />
            <span>{item.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <aside
      className={`store-index${collapsed ? " is-collapsed" : ""}${mobileOpen ? " is-mobile-open" : ""}`}
    >
      <button
        type="button"
        className="store-index-desktop-toggle"
        aria-label={collapsed ? "Mở mục lục" : "Thu gọn mục lục"}
        aria-expanded={!collapsed}
        onClick={() => setCollapsed(!collapsed)}
      >
        <i
          className="fa-solid fa-list"
          aria-hidden="true"
        />
        {!collapsed && <span>Mục lục</span>}
        {!collapsed && (
          <i
            className="fa-solid fa-chevron-left"
            aria-hidden="true"
          />
        )}
      </button>
      <button
        type="button"
        className="store-index-mobile-toggle"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen(!mobileOpen)}
      >
        <i
          className="fa-solid fa-list"
          aria-hidden="true"
        />
        Mục lục
      </button>
      {mobileOpen && (
        <button
          className="store-index-overlay"
          type="button"
          aria-label="Đóng mục lục"
          onClick={close}
        />
      )}
      <nav
        className="store-index-nav"
        aria-label="Mục lục website"
      >
        <button
          className="store-index-close"
          type="button"
          onClick={close}
          aria-label="Đóng mục lục"
        >
          <i
            className="fa-solid fa-xmark"
            aria-hidden="true"
          />
        </button>
        <h2>Khám phá</h2>
        {links(explore)}
        {!!categories.length && (
          <>
            <h2>Danh mục tour</h2>
            <CategoryLinks
              items={categories}
              pathname={pathname}
              onNavigate={close}
            />
          </>
        )}
        <h2>Chuyến đi của bạn</h2>
        {links(planning)}
      </nav>
    </aside>
  );
}
