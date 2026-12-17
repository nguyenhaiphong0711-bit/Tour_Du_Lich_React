"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api-client";

const titles: Record<string, string> = { login: "Đăng nhập quản trị", register: "Đăng ký tài khoản", "forgot-password": "Quên mật khẩu", "otp-password": "Xác thực OTP", "reset-password": "Đặt mật khẩu mới", "register-initial": "Đăng ký thành công" };
export default function AuthForm({ action }: { action: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    if(action === "reset-password" && form.get("password") !== form.get("confirmPassword")) {
      setError("Mật khẩu xác nhận chưa khớp.");
      setBusy(false);
      return;
    }
    form.delete("confirmPassword");
    form.delete("agree");
    const body: Record<string, unknown> = Object.fromEntries(form);
    if(action === "login") {
      body.rememberPassword = form.has("rememberPassword");
    }
    try {
      await api(`/admin/account/${action}`, { method: "POST", body: JSON.stringify(body) });
      const email = encodeURIComponent(String(form.get("email") || params.get("email") || ""));
      const next = action === "login" ? "/admin" : action === "register" ? "/admin/account/register-initial" : action === "forgot-password" ? `/admin/account/otp-password?email=${email}` : action === "otp-password" ? "/admin/account/reset-password" : "/admin/account/login";
      router.push(next);
    } catch(error) {
      setError(error instanceof Error ? error.message : "Không thể thực hiện yêu cầu.");
    } finally {
      setBusy(false);
    }
  };
  if(action === "register-initial") {
    return <div className="panel auth"><h1>Đã tạo tài khoản</h1><p>Tài khoản cần được quản trị viên kích hoạt và cấp quyền trước khi sử dụng.</p><Link href="/admin/account/login">Về đăng nhập</Link></div>;
  }
  return <form className="panel auth stack" onSubmit={submit}><p className="eyebrow">Tour Du Lịch</p><h1>{titles[action] || "Tài khoản"}</h1>
    {action === "register" && <label>Họ và tên<input name="fullName" autoComplete="name" required /></label>}
    {action !== "reset-password" && <label>Email<input type="email" name="email" autoComplete="username" defaultValue={params.get("email") || ""} required /></label>}
    {["login", "register", "reset-password"].includes(action) && <label>Mật khẩu<input name="password" type="password" autoComplete={action === "login" ? "current-password" : "new-password"} required minLength={action === "login" ? undefined : 8} /></label>}
    {action === "reset-password" && <label>Xác nhận mật khẩu<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} /></label>}
    {action === "register" && <label className="row"><input name="agree" type="checkbox" required />Tôi chấp nhận các điều khoản và điều kiện</label>}
    {action === "otp-password" && <label>Mã OTP<input name="otp" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required /></label>}
    {action === "login" && <label className="row"><input type="checkbox" name="rememberPassword" />Ghi nhớ đăng nhập</label>}
    {action === "login" && params.get("changed") === "1" && <p role="status" className="success">Đã đổi mật khẩu. Vui lòng đăng nhập lại.</p>}
    {error && <p role="alert" className="error">{error}</p>}<button disabled={busy}>{busy ? "Đang xử lý…" : "Tiếp tục"}</button>
    <div className="row"><Link href="/admin/account/login">Đăng nhập</Link><Link href="/admin/account/register">Đăng ký</Link><Link href="/admin/account/forgot-password">Quên mật khẩu</Link></div>
  </form>;
}
