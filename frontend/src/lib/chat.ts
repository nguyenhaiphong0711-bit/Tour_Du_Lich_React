import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

export type ChatMessage = {
  id: string;
  conversationId: string;
  sender: "visitor" | "staff";
  senderName: string;
  text: string;
  createdAt: string;
};

export type Conversation = {
  id: string;
  page: string;
  lastMessage: string;
  lastMessageAt: string;
  assignedTo: string | null;
  assignedName?: string;
  status: "open" | "closed";
  unreadStaff: number;
  unreadVisitor: number;
};

export const mergeMessage = (messages: ChatMessage[], message: ChatMessage) => {
  if(messages.some(item => item.id === message.id)) {
    return messages;
  }
  return [...messages, message].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
  );
};

export const createClientId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
};

export const useChatSocket = (
  enabled: boolean,
  visitorKey: string | null,
  onMessage: (message: ChatMessage) => void,
  onConnect: () => void
) => {
  const callbacks = useRef({ onMessage, onConnect });
  useEffect(() => {
    callbacks.current = { onMessage, onConnect };
  }, [onMessage, onConnect]);

  useEffect(() => {
    if(!enabled || process.env.NEXT_PUBLIC_CHAT_POLLING === "true") {
      return;
    }
    const url = process.env.NEXT_PUBLIC_CHAT_SOCKET_URL ||
      (window.location.port === "3000"
        ? window.location.protocol + "//" + window.location.hostname + ":5000"
        : window.location.origin);
    const socket = io(url, {
      withCredentials: true,
      auth: visitorKey ? { visitorKey } : {}
    });
    socket.on("chat:message", (message: ChatMessage) => callbacks.current.onMessage(message));
    socket.on("chat:assignments", () => callbacks.current.onConnect());
    socket.on("connect", () => callbacks.current.onConnect());
    return () => {
      socket.disconnect();
    };
  }, [enabled, visitorKey]);
};

export const chatTime = (date: string) => {
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date(date));
};
