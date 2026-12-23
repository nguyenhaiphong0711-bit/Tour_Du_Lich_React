"use client";
import { useState } from "react";
import type { AdminOrder } from "@/types/api";
import { api } from "@/lib/api-client";

export default function PhoneOrderPaymentLink({
  order,
  onCancelled
}: {
  order: Pick<
    AdminOrder,
    "code" | "phone" | "paymentMethod" | "paymentStatus" | "status"
  > &
    Partial<Pick<AdminOrder, "id" | "fullName" | "note">>;
  onCancelled?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    if (
      !order.id ||
      !window.confirm(
        "Hủy đơn này và hoàn số chỗ? Đơn đã thanh toán cần đối soát riêng."
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("/admin/phone-order/edit/" + order.id, {
        method: "PATCH",
        body: JSON.stringify({
          fullName: order.fullName,
          phone: order.phone,
          note: order.note || "",
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          status: "cancel"
        })
      });
      onCancelled?.();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không thể hủy đơn.");
    } finally {
      setBusy(false);
    }
  };
  if (!order.code || !order.phone) {
    return null;
  }
  const prepare = () => {
    const query = new URLSearchParams({
      orderCode: order.code,
      phone: order.phone
    });
    return new URL(`/order/success?${query}`, window.location.origin).href;
  };
  const copy = async () => {
    const url = prepare();
    setLink(url);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section className="panel phone-order-payment">
      <h2>Liên kết thanh toán</h2>
      <p>
        Gửi liên kết cho khách để xem đơn và thanh toán theo phương thức đã
        chọn.
      </p>
      <button
        type="button"
        onClick={copy}
      >
        {copied ? "Đã sao chép" : "Sao chép liên kết"}
      </button>
      {onCancelled && order.status !== "cancel" && (
        <button
          type="button"
          disabled={busy}
          onClick={cancel}
        >
          Hủy đơn
        </button>
      )}
      {error && (
        <p
          role="alert"
          className="error"
        >
          {error}
        </p>
      )}
      {link && (
        <input
          aria-label="Liên kết đơn hàng"
          readOnly
          value={link}
          onFocus={(event) => event.target.select()}
        />
      )}
    </section>
  );
}
