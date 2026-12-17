"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

export default function Newsletter() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const subscribe = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const result = await api("/contact/create", { method: "POST", body: JSON.stringify({ email: form.get("email") }) });
      setMessage(result.message || "Đã đăng ký nhận tin.");
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Chưa đăng ký được.");
    } finally {
      setBusy(false);
    }
  };
  return <form onSubmit={subscribe}><label>Nhận thông tin hành trình mới<input type="email" name="email" placeholder="Email của bạn" required /></label><button disabled={busy} style={{ marginTop: 8 }}>Đăng ký nhận tin</button>{message && <p role="status">{message}</p>}</form>;
}
