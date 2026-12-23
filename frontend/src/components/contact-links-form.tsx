"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";

type ContactLinks = {
  facebookUrl: string;
  zaloUrl: string;
  supportPhone: string;
};

export default function ContactLinksForm({
  initial,
  refresh
}: {
  initial?: ContactLinks;
  refresh: (message: string) => void;
}) {
  const [links, setLinks] = useState<ContactLinks>(
    initial || {
      facebookUrl: "",
      zaloUrl: "",
      supportPhone: ""
    }
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api("/admin/setting/contact-links", {
        method: "PATCH",
        body: JSON.stringify(links)
      });
      refresh(result.message || "Đã lưu liên kết tư vấn.");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không thể lưu liên kết."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="panel business-form"
      onSubmit={save}
    >
      <label>
        Facebook hoặc Messenger
        <input
          type="url"
          placeholder="https://m.me/ten-trang"
          value={links.facebookUrl}
          onChange={(event) =>
            setLinks({ ...links, facebookUrl: event.target.value })
          }
        />
      </label>
      <label>
        Zalo
        <input
          type="url"
          placeholder="https://zalo.me/so-dien-thoai"
          value={links.zaloUrl}
          onChange={(event) =>
            setLinks({ ...links, zaloUrl: event.target.value })
          }
        />
      </label>
      <label>
        Số điện thoại tư vấn
        <input
          type="tel"
          placeholder="Nhập số điện thoại"
          value={links.supportPhone}
          onChange={(event) =>
            setLinks({ ...links, supportPhone: event.target.value })
          }
        />
      </label>
      <p>Để trống mục nào thì nút liên hệ tương ứng sẽ ẩn.</p>
      {error && <p role="alert">{error}</p>}
      <button
        type="submit"
        disabled={busy}
      >
        {busy ? "Đang lưu…" : "Lưu liên kết"}
      </button>
    </form>
  );
}
