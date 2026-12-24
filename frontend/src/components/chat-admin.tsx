"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import {
  chatTime,
  createClientId,
  mergeMessage,
  useChatSocket,
  type ChatMessage,
  type Conversation
} from "@/lib/chat";

export default function ChatAdmin({ initial }: { initial: unknown }) {
  const [conversations, setConversations] = useState<Conversation[]>(
    Array.isArray(initial) ? (initial as Conversation[]) : []
  );
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const selectedRef = useRef(selected);
  const bottom = useRef<HTMLDivElement>(null);
  const pending = useRef<{
    conversation: string;
    text: string;
    id: string;
  } | null>(null);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const refreshList = useCallback(async () => {
    try {
      const result = await api<{ conversations: Conversation[] }>(
        "/admin/chat/list"
      );
      setConversations(result.data?.conversations || []);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không tải được hội thoại."
      );
    }
  }, []);

  const refreshMessages = useCallback(async (id: string) => {
    if (!id) {
      return;
    }
    try {
      const result = await api<{ messages: ChatMessage[] }>(
        `/admin/chat/${id}/messages`
      );
      if (selectedRef.current === id) {
        setMessages((previous) =>
          (result.data?.messages || []).reduce(mergeMessage, previous)
        );
      }
    } catch (error) {
      if (selectedRef.current === id) {
        setError(
          error instanceof Error ? error.message : "Không tải được tin nhắn."
        );
      }
    }
  }, []);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_CHAT_POLLING !== "true") return;
    const heartbeat = () => {
      void api("/admin/chat/heartbeat", { method: "POST", body: "{}" }).catch(
        () => {}
      );
    };
    heartbeat();
    const timer = setInterval(heartbeat, 15000);
    return () => clearInterval(timer);
  }, []);

  useChatSocket(
    true,
    null,
    (message) => {
      if (message.conversationId === selectedRef.current) {
        setMessages((previous) => mergeMessage(previous, message));
        void refreshMessages(message.conversationId);
      }
      void refreshList();
    },
    () => {
      void refreshList();
      void refreshMessages(selectedRef.current);
    }
  );

  useEffect(() => {
    setMessages([]);
    setError("");
    if (selected) {
      void refreshMessages(selected).then(refreshList);
    }
    const timer = setInterval(
      () => {
        void refreshList();
        void refreshMessages(selectedRef.current);
      },
      process.env.NEXT_PUBLIC_CHAT_POLLING === "true" ? 5000 : 20000
    );
    return () => clearInterval(timer);
  }, [selected, refreshList, refreshMessages]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    const id = selected;
    if (!text || !id || sending) {
      return;
    }
    setSending(true);
    setError("");
    try {
      if (
        !pending.current ||
        pending.current.text !== text ||
        pending.current.conversation !== id
      ) {
        pending.current = { conversation: id, text, id: createClientId() };
      }
      const result = await api<{ message: ChatMessage }>(
        `/admin/chat/${id}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ text, clientId: pending.current.id })
        }
      );
      if (selectedRef.current === id) {
        if (result.data?.message) {
          setMessages((previous) =>
            mergeMessage(previous, result.data!.message)
          );
        }
        setDraft("");
      }
      pending.current = null;
      void refreshList();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Gửi tin nhắn thất bại."
      );
    } finally {
      setSending(false);
    }
  };

  const closeConversation = async () => {
    if (!selected || !window.confirm("Kết thúc hội thoại này?")) {
      return;
    }
    try {
      await api(`/admin/chat/${selected}/close`, {
        method: "PATCH",
        body: "{}"
      });
      await refreshList();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không thể kết thúc hội thoại."
      );
    }
  };

  const current = conversations.find((item) => item.id === selected);
  const filtered = conversations.filter((item) =>
    `${item.id} ${item.lastMessage} ${item.page}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <section className="tour-chat-inbox">
      <div className="tour-chat-sidebar">
        <h2>Hội thoại</h2>
        <input
          aria-label="Tìm hội thoại"
          placeholder="Tìm tin nhắn hoặc trang..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="tour-chat-conversations">
          {!filtered.length && <p>Chưa có hội thoại phù hợp.</p>}
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              className={selected === item.id ? "active" : ""}
              onClick={() => {
                selectedRef.current = item.id;
                setSelected(item.id);
                setDraft("");
              }}
            >
              <span className="tour-chat-avatar">
                <i className="fa-solid fa-user" />
              </span>
              <span className="tour-chat-preview">
                <strong>Khách hàng · {item.id.slice(-6).toUpperCase()}</strong>
                <span>{item.lastMessage || "Cuộc trò chuyện mới"}</span>
                <small>
                  {chatTime(item.lastMessageAt)} ·{" "}
                  {item.status === "closed"
                    ? "Đã kết thúc"
                    : item.assignedName || "Đang chờ"}
                </small>
              </span>
              {item.unreadStaff > 0 && (
                <b className="tour-chat-count">{item.unreadStaff}</b>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="tour-chat-thread">
        {current ? (
          <>
            <header>
              <strong>Khách hàng · {current.id.slice(-6).toUpperCase()}</strong>
              <small>Trang khách mở lúc bắt đầu · {current.page}</small>
              <small>
                Phụ trách · {current.assignedName || "Đang chờ nhân viên"}
              </small>
              {current.status === "open" && (
                <button
                  type="button"
                  onClick={closeConversation}
                >
                  Kết thúc hội thoại
                </button>
              )}
            </header>
            <div
              className="tour-chat-messages"
              role="log"
              aria-live="polite"
            >
              {messages.map((message) => (
                <div
                  className={`tour-chat-bubble ${message.sender}`}
                  key={message.id}
                >
                  <div>{message.text}</div>
                  <small>
                    {message.senderName} · {chatTime(message.createdAt)}
                  </small>
                </div>
              ))}
              <div ref={bottom} />
            </div>
            <form
              className="tour-chat-compose"
              onSubmit={send}
            >
              <input
                aria-label="Trả lời khách hàng"
                placeholder={
                  current.status === "closed"
                    ? "Hội thoại đã kết thúc"
                    : "Nhập câu trả lời..."
                }
                disabled={current.status === "closed"}
                maxLength={2000}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button
                type="submit"
                disabled={
                  sending || !draft.trim() || current.status === "closed"
                }
              >
                Gửi
              </button>
            </form>
          </>
        ) : (
          <div className="tour-chat-empty">
            Chọn một hội thoại để bắt đầu hỗ trợ khách hàng.
          </div>
        )}
        {error && (
          <p
            className="tour-chat-error"
            role="alert"
          >
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
