"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { readCart } from "@/lib/cart";

export default function CartLink() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => setCount(readCart().length);
    update();
    window.addEventListener("storage", update);
    window.addEventListener("tour-cart-change", update);
    window.addEventListener("focus", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("tour-cart-change", update);
      window.removeEventListener("focus", update);
    };
  }, [pathname]);
  return (
    <Link
      href="/cart"
      aria-label={`Giỏ hàng (${count})`}
    >
      <img
        src="/assets/images/icon-cart.svg"
        alt=""
      />
      <span aria-label={`${count} tour trong giỏ`}>{count}</span>
    </Link>
  );
}
