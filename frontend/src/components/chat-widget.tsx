"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { ChatIcon, FacebookIcon, PhoneIcon, ZaloIcon } from "./contact-icons";
import {
  chatTime,
  createClientId,
  mergeMessage,
  useChatSocket,
  type ChatMessage
} from "@/lib/chat";

const storageKey = "tour-chat-visitor";

export default function ChatWidget({
  facebookUrl,
  zaloUrl,
  phone
}: {
  facebookUrl?: string;
  zaloUrl?: string;
  phone?: string;
}) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [unread, setUnread] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const pending = useRef<{ text: string; id: string } | null>(null);

  useEffect(() => {
    try {
      setKey(localStorage.getItem(storageKey));
    } catch {
      // Trình duyệt có thể chặn lưu trữ cục bộ.
    }
  }, []);

  const load = useCallback(async () => {
    if (!key) {
      return;
    }
    try {
      const result = await api<{ messages: ChatMessage[] }>("/chat/messages", {
        headers: { Authorization: "Bearer " + key }
      });
      setMessages((previous) =>
        (result.data?.messages || []).reduce(mergeMessage, previous)
      );
      setError("");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setKey(null);
        setMessages([]);
        try {
          localStorage.removeItem(storageKey);
        } catch {}
      } else {
        setError("Chưa tải được lịch sử chat. Vui lòng thử lại.");
      }
    }
  }, [key]);

  useChatSocket(
    !!key,
    key,
    (message) => {
      setMessages((previous) => mergeMessage(previous, message));
      if (!open && message.sender === "staff") {
        setUnread(true);
      }
    },
    () => {
      if (open) {
        void load();
      }
    }
  );

  useEffect(() => {
    if (!open || !key) {
      return;
    }
    void load();
    const timer = setInterval(
      () => void load(),
      process.env.NEXT_PUBLIC_CHAT_POLLING === "true" ? 5000 : 20000
    );
    return () => clearInterval(timer);
  }, [open, key, load]);

  useEffect(() => {
    if (open) {
      bottom.current?.scrollIntoView({ block: "nearest" });
    }
  }, [messages, open]);

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) {
      return;
    }
    setSending(true);
    setError("");
    try {
      let visitorKey = key;
      if (!visitorKey) {
        const session = await api<{ visitorKey: string }>("/chat/session", {
          method: "POST",
          body: JSON.stringify({ page: window.location.pathname })
        });
        visitorKey = session.data?.visitorKey || null;
        if (!visitorKey) {
          throw new Error("Không thể tạo phiên chat.");
        }
        setKey(visitorKey);
        try {
          localStorage.setItem(storageKey, visitorKey);
        } catch {}
      }
      if (!pending.current || pending.current.text !== text) {
        pending.current = { text, id: createClientId() };
      }
      const result = await api<{ message: ChatMessage }>("/chat/messages", {
        method: "POST",
        headers: { Authorization: "Bearer " + visitorKey },
        body: JSON.stringify({ text, clientId: pending.current.id })
      });
      if (result.data?.message) {
        setMessages((previous) => mergeMessage(previous, result.data!.message));
      }
      pending.current = null;
      setDraft("");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Gửi tin nhắn thất bại."
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <aside
      className="tour-chat-widget"
      aria-label="Chat tư vấn"
    >
      {!open && (
        <nav
          className="tour-contact-links"
          aria-label="Liên hệ nhanh"
        >
          {facebookUrl?.startsWith("https://") ? (
            <a
              className="contact-facebook"
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Liên hệ Facebook"
              title="Facebook"
            >
              <FacebookIcon />
            </a>
          ) : (
            <button
              className="contact-facebook"
              type="button"
              disabled
              aria-label="Facebook chưa cấu hình"
              title="Facebook chưa được cấu hình"
            >
              <FacebookIcon />
            </button>
          )}
          {zaloUrl?.startsWith("https://") ? (
            <a
              className="contact-zalo"
              href={zaloUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Liên hệ Zalo"
              title="Zalo"
            >
              <ZaloIcon />
            </a>
          ) : (
            <button
              className="contact-zalo"
              type="button"
              disabled
              aria-label="Zalo chưa cấu hình"
              title="Zalo chưa được cấu hình"
            >
              <ZaloIcon />
            </button>
          )}
          {phone && /^\+?[0-9][0-9 ()-]{7,24}$/.test(phone) ? (
            <a
              className="contact-phone"
              href={`tel:${phone.replace(/[ ()-]/g, "")}`}
              aria-label={`Gọi tư vấn ${phone}`}
              title={`Gọi ${phone}`}
            >
              <PhoneIcon />
            </a>
          ) : (
            <button
              className="contact-phone"
              type="button"
              disabled
              aria-label="Điện thoại chưa cấu hình"
              title="Số điện thoại chưa được cấu hình"
            >
              <PhoneIcon />
            </button>
          )}
        </nav>
      )}
      {open && (
        <section
          className="tour-chat-panel"
          id="tour-chat-panel"
        >
          <header className="tour-chat-header">
            <div>
              <strong>Hỗ trợ du lịch</strong>
              <span>Nhắn tin với nhân viên tư vấn</span>
            </div>
            <button
              type="button"
              aria-label="Đóng chat"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </header>
          <div
            className="tour-chat-messages"
            role="log"
            aria-live="polite"
          >
            <p className="tour-chat-welcome">
              Xin chào! Bạn cần tư vấn tour nào ạ?
            </p>
            {messages.map((message) => (
              <div
                className={`tour-chat-bubble ${message.sender}`}
                key={message.id}
              >
                <div>{message.text}</div>
                <small>{chatTime(message.createdAt)}</small>
              </div>
            ))}
            <div ref={bottom} />
          </div>
          {error && (
            <p
              className="tour-chat-error"
              role="alert"
            >
              {error}
            </p>
          )}
          <form
            className="tour-chat-compose"
            onSubmit={send}
          >
            <input
              aria-label="Tin nhắn"
              placeholder="Nhập tin nhắn..."
              maxLength={2000}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
            >
              Gửi
            </button>
          </form>
        </section>
      )}
      <button
        className="tour-chat-toggle"
        type="button"
        aria-label={open ? "Thu nhỏ chat" : "Mở chat tư vấn"}
        aria-expanded={open}
        aria-controls="tour-chat-panel"
        onClick={() => {
          setOpen(!open);
          setUnread(false);
        }}
      >
        <ChatIcon open={open} />
        {!open && unread && <span className="tour-chat-dot" />}
      </button>
    </aside>
  );
}
