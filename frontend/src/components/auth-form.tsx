"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api-client";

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
    if (
      action === "reset-password" &&
      form.get("password") !== form.get("confirmPassword")
    ) {
      setError("Mật khẩu xác nhận chưa khớp.");
      setBusy(false);
      return;
    }
    form.delete("confirmPassword");
    form.delete("agree");
    const body: Record<string, unknown> = Object.fromEntries(form);
    if (action === "login") {
      body.rememberPassword = form.has("rememberPassword");
    }
    try {
      await api(`/admin/account/${action}`, {
        method: "POST",
        body: JSON.stringify(body)
      });
      const email = encodeURIComponent(
        String(form.get("email") || params.get("email") || "")
      );
      const next =
        action === "login"
          ? "/admin"
          : action === "register"
            ? "/admin/account/register-initial"
            : action === "forgot-password"
              ? `/admin/account/otp-password?email=${email}`
              : action === "otp-password"
                ? "/admin/account/reset-password"
                : "/admin/account/login";
      router.push(next);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không thể thực hiện yêu cầu."
      );
    } finally {
      setBusy(false);
    }
  };
  if (action === "register-initial") {
    return (
      <div className="original-admin">
        <div className="page-account">
          <div className="form-account">
            <h2 className="inner-title">Tài khoản đã được khởi tạo</h2>
            <p className="inner-desc">
              Vui lòng chờ phê duyệt của quản trị viên
            </p>
            <div className="inner-more">
              <span>Đã được phê duyệt?</span>
              <Link href="/admin/account/login">Đăng nhập</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }
  const pageTitles: Record<string, string> = {
    login: "Đăng nhập",
    register: "Đăng ký",
    "forgot-password": "Quên mật khẩu",
    "otp-password": "Nhập mã OTP",
    "reset-password": "Đổi mật khẩu"
  };
  const descriptions: Record<string, string> = {
    login: "Vui lòng nhập email và mật khẩu để tiếp tục",
    register: "Tạo một tài khoản để tiếp tục",
    "forgot-password": "Vui lòng nhập email để tiếp tục",
    "otp-password": "Vui lòng nhập mã OTP để tiếp tục",
    "reset-password": "Vui lòng nhập mật khẩu để tiếp tục"
  };
  const buttons: Record<string, string> = {
    login: "Đăng Nhập",
    register: "Đăng Ký",
    "forgot-password": "Gửi mã OTP",
    "otp-password": "Xác thực",
    "reset-password": "Thay đổi"
  };
  const field = (
    name: string,
    label: string,
    type = "text",
    placeholder = ""
  ) => (
    <div className="inner-group">
      <label
        htmlFor={name}
        className="inner-label"
      >
        {label}
      </label>
      <input
        className="inner-control"
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        defaultValue={name === "email" ? params.get("email") || "" : ""}
        autoComplete={
          name === "email"
            ? "username"
            : type === "password"
              ? action === "login"
                ? "current-password"
                : "new-password"
              : name === "fullName"
                ? "name"
                : "one-time-code"
        }
        minLength={type === "password" && action !== "login" ? 8 : undefined}
        required
      />
    </div>
  );
  return (
    <div className="original-admin">
      <div className="page-account">
        <div className="form-account">
          <h1 className="inner-title">{pageTitles[action] || "Tài khoản"}</h1>
          <div className="inner-desc">{descriptions[action]}</div>
          <form
            className="inner-form"
            onSubmit={submit}
          >
            {action === "register" &&
              field("fullName", "Họ tên", "text", "Ví dụ: Lê Văn A")}
            {["login", "register", "forgot-password"].includes(action) &&
              field("email", "Email", "email", "Ví dụ: levana@gmail.com")}
            {action === "otp-password" && (
              <>
                <input
                  type="hidden"
                  name="email"
                  value={params.get("email") || ""}
                />
                {field("otp", "Mã OTP", "text", "Ví dụ: 123456")}
              </>
            )}
            {["login", "register", "reset-password"].includes(action) &&
              field(
                "password",
                action === "reset-password" ? "Mật khẩu mới" : "Mật khẩu",
                "password"
              )}
            {action === "reset-password" &&
              field("confirmPassword", "Xác nhận mật khẩu", "password")}
            {action === "login" && (
              <div className="inner-meta">
                <div className="inner-confirm">
                  <input
                    className="inner-check"
                    id="remember-password"
                    type="checkbox"
                    name="rememberPassword"
                  />
                  <label
                    className="inner-label"
                    htmlFor="remember-password"
                  >
                    Nhớ mật khẩu
                  </label>
                </div>
                <Link
                  className="inner-button-link"
                  href="/admin/account/forgot-password"
                >
                  Quên mật khẩu?
                </Link>
              </div>
            )}
            {action === "register" && (
              <div className="inner-meta">
                <div className="inner-confirm">
                  <input
                    className="inner-check"
                    name="agree"
                    id="agree"
                    type="checkbox"
                    required
                  />
                  <label
                    className="inner-label"
                    htmlFor="agree"
                  >
                    Tôi chấp nhận các điều khoản và điều kiện
                  </label>
                </div>
              </div>
            )}
            {action === "login" && params.get("changed") === "1" && (
              <p
                role="status"
                className="success"
              >
                Đã đổi mật khẩu. Vui lòng đăng nhập lại.
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="error"
              >
                {error}
              </p>
            )}
            <button
              className="inner-button"
              aria-label="Tiếp tục"
              disabled={busy}
            >
              {busy ? "Đang xử lý…" : buttons[action]}
            </button>
          </form>
          <div className="inner-more">
            <span>
              {action === "login"
                ? "Bạn chưa có tài khoản?"
                : action === "register"
                  ? "Bạn đã có tài khoản?"
                  : "Bạn đã nhớ mật khẩu?"}
            </span>
            <Link
              href={
                action === "login"
                  ? "/admin/account/register"
                  : "/admin/account/login"
              }
            >
              {action === "login" ? "Tạo tài khoản" : "Đăng nhập"}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
