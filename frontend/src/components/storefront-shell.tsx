"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api-client";
import type { Entity, PageData } from "@/types/api";
import Newsletter from "./newsletter";
import CartLink from "./cart-link";
import ChatWidget from "./chat-widget";
import StorefrontIndex from "./storefront-index";
function Categories({ items }: { items: Entity[] }) {
  return (
    <>
      {items.map((item) => (
        <li key={item.id}>
          <Link href={`/category/${item.slug}`}>{item.name}</Link>
          {!!item.children?.length && (
            <ul>
              <Categories items={item.children} />
            </ul>
          )}
        </li>
      ))}
    </>
  );
}
export default function StorefrontShell({
  data,
  children
}: {
  data: PageData;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [failedLogo, setFailedLogo] = useState("");
  const [customerName, setCustomerName] = useState("");

  useEffect(() => {
    const syncCustomer = (event: Event) => {
      const detail = (event as CustomEvent<{ fullName?: string }>).detail;
      setCustomerName(detail?.fullName?.trim() || "");
    };
    window.addEventListener("customer-auth-changed", syncCustomer);
    void api<{ profile: { fullName: string } }>("/customer/me")
      .then((result) => {
        syncCustomer(
          new CustomEvent("customer-auth-changed", {
            detail: { fullName: result.data?.profile.fullName || "" }
          })
        );
      })
      .catch(() => setCustomerName(""));
    return () => {
      window.removeEventListener("customer-auth-changed", syncCustomer);
    };
  }, []);
  const site = data.settingWebsiteInfo;
  const name = site?.websiteName || "Tour Du Lịch";
  const showLogo = !!site?.logo && site.logo !== failedLogo;
  const logo = (
    <Link href="/">
      {showLogo && (
        <img
          className="site-logo-image"
          alt={name}
          src={site?.logo}
          onError={() => setFailedLogo(site?.logo || "")}
          width="180"
          height="60"
        />
      )}
      <span
        className="site-logo-name"
        hidden={showLogo}
      >
        {name}
      </span>
    </Link>
  );
  return (
    <div className="original-client">
      <div className="top-header">
        <div className="container">
          <div className="inner-wrap">
            <div className="inner-item">
              <i className="fa-solid fa-phone" />
              {site?.phone}
            </div>
            <div className="inner-item">
              <i className="fa-solid fa-envelope" />
              {site?.email}
            </div>
            <div className="inner-item">
              <i className="fa-solid fa-building" />
              {site?.address}
            </div>
          </div>
        </div>
      </div>
      <header className="header">
        <div className="container">
          <div className="inner-wrap">
            <button
              className="inner-menu-mobile"
              aria-label="Mở menu"
              onClick={() => setOpen(!open)}
            >
              <i className="fa-solid fa-bars" />
            </button>
            <div className="inner-logo">{logo}</div>
            <nav className={`inner-menu${open ? " active" : ""}`}>
              <div
                className="inner-overlay"
                onClick={() => setOpen(false)}
              />
              <ul>
                <li>
                  <Link href="/">Trang Chủ</Link>
                </li>
                <Categories items={data.categoryList || []} />
                <li>
                  <Link href="/#lien-he">Liên hệ</Link>
                </li>
              </ul>
            </nav>
            <div className="inner-cart">
              <div className="customer-account-actions">
                {customerName ? (
                  <Link
                    href="/account"
                    className="customer-account-name"
                    title={customerName}
                  >
                    <i
                      className="fa-solid fa-user"
                      aria-hidden="true"
                    />
                    <span>{customerName}</span>
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/account?mode=signin"
                      className="customer-account-auth-link"
                    >
                      Đăng nhập
                    </Link>
                    <Link
                      href="/account?mode=signup"
                      className="customer-account-auth-link customer-account-auth-link-primary"
                    >
                      Đăng ký
                    </Link>
                  </>
                )}
              </div>
              <CartLink />
            </div>
          </div>
        </div>
      </header>
      <div className="storefront-body">
        <StorefrontIndex categories={data.categoryList || []} />
        <div className="storefront-content">{children}</div>
      </div>
      <footer
        className="footer"
        id="lien-he"
      >
        <div className="container">
          <div className="inner-top">
            <div className="inner-title">
              Đăng ký nhận lịch trình và ưu đãi mới
            </div>
            <Newsletter />
          </div>
          <div className="inner-middle">
            <nav className="inner-links">
              <ul>
                <li>
                  <Link href="/">Trang chủ</Link>
                </li>
                <Categories items={data.categoryList || []} />
                <li>
                  <Link href="/#lien-he">Liên hệ</Link>
                </li>
                {site?.phone && (
                  <li>
                    <a href={`tel:${site.phone}`}>Gọi {site.phone}</a>
                  </li>
                )}
                {site?.email && (
                  <li>
                    <a href={`mailto:${site.email}`}>{site.email}</a>
                  </li>
                )}
              </ul>
            </nav>
          </div>
          <div className="inner-bottom">
            <div className="inner-copyright">
              © {new Date().getFullYear()} {name}
            </div>
            <div className="inner-logo">{logo}</div>
          </div>
        </div>
      </footer>
      <ChatWidget
        facebookUrl={site?.facebookUrl}
        zaloUrl={site?.zaloUrl}
        phone={site?.supportPhone ?? site?.phone}
      />
    </div>
  );
}
