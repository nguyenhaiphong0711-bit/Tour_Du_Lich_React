"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { PageData } from "@/types/api";
import Icon from "./icon";
import OperationsNotifications from "./operations-notifications";
import { useChatSocket } from "@/lib/chat";

const groups = [
  {
    label: "ĐIỀU HÀNH",
    items: [
      ["dashboard", "Tổng quan", "dashboard-view", "grid"],
      ["business/list", "Đối tác và tài chính", "business-manage", "wallet"],
      [
        "reconciliation/list",
        "Đối soát thanh toán",
        "finance-reconcile",
        "wallet"
      ],
      [
        "finance-report/list",
        "Dòng tiền tài chính",
        "finance-reconcile",
        "wallet"
      ],
      [
        "payable-approval/list",
        "Duyệt khoản chi nhà cung cấp",
        "finance-reconcile",
        "wallet"
      ],
      [
        "departure-settlement/list",
        "Quyết toán chuyến tour",
        "finance-reconcile",
        "wallet"
      ],
      ["schedule/list", "Lịch điều hành theo tháng", "calendar-view", "map"],
      [
        "business/loyalty",
        "Điểm thưởng và voucher",
        "business-manage",
        "ticket"
      ],
      ["business/waitlist", "Danh sách chờ chỗ", "business-manage", "users"],
      ["operations/list", "Vận hành và CRM", "operations-manage", "orders"],
      ["operations/pipeline", "Sales Pipeline", "operations-manage", "orders"],
      ["travel/list", "Yêu cầu và báo giá", "operations-manage", "orders"],
      ["guide/list", "Đoàn hướng dẫn viên", "guide-serve", "ticket"],
      [
        "guide-feedback",
        "Đánh giá hướng dẫn viên",
        "operations-manage",
        "mail"
      ],
      ["departure/list", "Lịch khởi hành", "tour-edit", "map"],
      [
        "departure-operations/list",
        "Điều hành chuyến đi",
        "operations-manage",
        "map"
      ],
      ["tour/list", "Quản lý tour", "tour-view", "map"],
      ["category/list", "Danh mục tour", "category-view", "layers"],
      ["phone-order/list", "Đặt tour tổng đài", "phone-order-manage", "orders"],
      ["order/list", "Đơn đặt tour", "order-view", "orders"],
      ["user/list", "Khách hàng", "user-view", "users"]
    ]
  },
  {
    label: "CÔNG CỤ",
    items: [
      ["chat/list", "Chat khách hàng", "chat-serve", "mail"],
      ["blog/list", "Tin tức mới", "setting-manage", "layers"],
      ["review/list", "Đánh giá và bình luận", "setting-manage", "mail"],
      ["review/invitations", "Thư mời đánh giá", "setting-manage", "mail"],
      [
        "review/care",
        "Chăm sóc và theo dõi đánh giá",
        "operations-manage",
        "users"
      ],
      ["banner/list", "Quản lý banner", "setting-manage", "layers"],
      ["coupon/list", "Mã giảm giá", "coupon-manage", "ticket"],
      ["contact/list", "Thông tin liên hệ", "contact-view", "mail"]
    ]
  },
  {
    label: "QUẢN TRỊ HỆ THỐNG",
    items: [
      ["setting/branding", "Logo trang chủ", "setting-manage", "plane"],
      ["setting/contact-links", "Liên kết tư vấn", "setting-manage", "mail"],
      [
        "setting/account-admin/list",
        "Tài khoản quản trị",
        "setting-manage",
        "users"
      ],
      ["setting/role/list", "Phân quyền", "setting-manage", "layers"],
      ["setting/list", "Cài đặt chung", "setting-manage", "settings"]
    ]
  }
];
export default function AdminChrome({
  path,
  data,
  logout,
  children
}: {
  path: string;
  data: PageData;
  logout: () => void;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const permissions = data.permissions || [];
  const canSee = (permission: string) =>
    permissions.includes(permission) ||
    (permission === "calendar-view" &&
      ["business-manage", "setting-manage", "calendar-team-manage"].some(
        (value) => permissions.includes(value)
      )) ||
    ([
      "chat-serve",
      "phone-order-manage",
      "operations-manage",
      "business-manage",
      "finance-reconcile",
      "calendar-team-manage"
    ].includes(permission) &&
      permissions.includes("setting-manage"));
  useChatSocket(
    canSee("chat-serve"),
    null,
    () => {},
    () => {}
  );
  const account = data.account as
    | { fullName?: string; avatar?: string; roleName?: string }
    | undefined;
  const active = (route: string) => {
    if (route === "setting/list") {
      return ["setting/list", "setting/website-info"].includes(path);
    }
    return (
      route === path ||
      (route.endsWith("/list") && path.startsWith(route.slice(0, -4)))
    );
  };
  return (
    <>
      <OperationsNotifications enabled={canSee("operations-manage")} />
      <div
        className={`original-admin${collapsed ? " nav-collapsed" : ""}${mobileOpen ? " sidebar-open" : ""}`}
      >
        <a
          className="skip-link"
          href="#main-content"
        >
          Đến nội dung chính
        </a>
        <header className="header">
          <div className="header-start">
            <button
              className="inner-button-menu"
              type="button"
              aria-label="Thu gọn hoặc mở menu"
              aria-controls="admin-sidebar"
              aria-expanded={mobileOpen || collapsed}
              onClick={() => {
                if (window.matchMedia("(max-width:991px)").matches) {
                  setMobileOpen(!mobileOpen);
                } else {
                  setCollapsed(!collapsed);
                }
              }}
            >
              <Icon name="menu" />
            </button>
            <div className="header-context">
              <Link href="/admin">Không gian quản trị</Link>
              <Icon
                name="chevron"
                size={12}
              />
              <span>{data.pageTitle || "Quản trị"}</span>
            </div>
          </div>
          <div className="header-tools">
            {permissions.includes("tour-view") && (
              <form
                className="global-search"
                action="/admin/tour/list"
                role="search"
              >
                <Icon
                  name="search"
                  size={18}
                />
                <input
                  type="search"
                  name="keyword"
                  placeholder="Tìm nhanh tour..."
                  aria-label="Tìm nhanh tour"
                />
                <kbd>⌘ K</kbd>
              </form>
            )}
            <Link
              className="header-account"
              href="/admin/profile/edit"
              aria-label="Thông tin tài khoản"
            >
              <div className="avatar">
                {account?.avatar ? (
                  <img
                    src={account.avatar}
                    alt=""
                  />
                ) : (
                  <span>
                    {(account?.fullName || "A").charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="account-text">
                <strong>{account?.fullName || "Tài khoản"}</strong>
                <span>{account?.roleName || "Chưa gán nhóm quyền"}</span>
              </div>
              <Icon
                name="chevron"
                size={14}
              />
            </Link>
          </div>
        </header>
        <div
          className={`sider-overlay${mobileOpen ? " active" : ""}`}
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
        />
        <nav
          className={`sider${mobileOpen ? " active" : ""}`}
          id="admin-sidebar"
          aria-label="Điều hướng quản trị"
        >
          <Link
            className="sidebar-brand"
            href="/admin"
            aria-label="Tour Admin · Trang quản trị"
          >
            <div className="brand-symbol">
              <Icon
                name="plane"
                size={22}
              />
            </div>
            <div className="brand-copy">
              <strong>Tour Admin</strong>
              <span>Quản lý hành trình</span>
            </div>
          </Link>
          <div className="sidebar-navigation">
            {groups.map((group) => (
              <div key={group.label}>
                {group.items.some(([, , permission]) => canSee(permission)) && (
                  <>
                    <div className="nav-label">{group.label}</div>
                    <ul className="inner-menu">
                      {group.items
                        .filter(([, , permission]) => canSee(permission))
                        .map(([route, label, , icon]) => (
                          <li key={route}>
                            <Link
                              className={active(route) ? "active" : ""}
                              aria-current={active(route) ? "page" : undefined}
                              href={`/admin/${route}`}
                              title={label}
                              onClick={() => setMobileOpen(false)}
                            >
                              <Icon name={icon} />
                              <span>{label}</span>
                            </Link>
                          </li>
                        ))}
                    </ul>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="sidebar-bottom">
            <a
              className="visit-site"
              href="/"
              target="_blank"
              rel="noopener"
            >
              <Icon
                name="external"
                size={18}
              />
              <span>Xem website</span>
              <Icon
                name="arrow"
                size={16}
              />
            </a>
            <ul className="inner-menu">
              <li>
                <Link
                  className={path.startsWith("profile/") ? "active" : ""}
                  href="/admin/profile/edit"
                >
                  <Icon name="user" />
                  <span>Tài khoản của tôi</span>
                </Link>
              </li>
              <li>
                <button
                  className="inner-logout"
                  onClick={logout}
                >
                  <Icon name="logout" />
                  <span>Đăng xuất</span>
                </button>
              </li>
            </ul>
            <div className="sidebar-version">Không gian quản trị tour</div>
          </div>
        </nav>
        <main
          className="main"
          id="main-content"
        >
          {children}
        </main>
      </div>
    </>
  );
}
