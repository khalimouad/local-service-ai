"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { MessageCircle, X, Send, Sparkles, ExternalLink, Loader2 } from "lucide-react";
import { buildWhatsAppLink } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "human_agent";
  content: string;
  handoffTriggered?: boolean;
  whatsappFallbackUrl?: string | null;
}

interface ChatWidgetProps {
  slug: string;
  businessName: string;
  primaryColor: string;
  whatsappDisplayNumber: string | null;
  phoneNumber: string | null;
}

const STARTER_CHIPS = [
  "Check repair prices",
  "Opening hours",
  "Location",
];

function getOrCreateSessionId(slug: string): string {
  const key = `lsai_session_${slug}`;
  if (typeof window === "undefined") return "";
  let existing = window.localStorage.getItem(key);
  if (!existing) {
    existing =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, existing);
  }
  return existing;
}

function renderFormattedText(text: string) {
  // Safe lightweight renderer for **bold** and line breaks
  const lines = text.split("\n");
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {parts.map((part, partIdx) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={partIdx} className="font-semibold">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={partIdx}>{part}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export function ChatWidget({
  slug,
  businessName,
  primaryColor,
  whatsappDisplayNumber,
  phoneNumber,
}: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [showPromptBubble, setShowPromptBubble] = useState(true);
  const [sessionId, setSessionId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sid = getOrCreateSessionId(slug);
    setSessionId(sid);

    // Load previous conversation history for returning visitors
    fetch(`/api/chat?slug=${encodeURIComponent(slug)}&sessionId=${encodeURIComponent(sid)}`)
      .then((res) => (res.ok ? res.json() : { messages: [] }))
      .then((data: { messages?: ChatMessage[] }) => {
        if (data.messages && data.messages.length > 0) {
          setMessages(data.messages);
          setShowPromptBubble(false);
        }
      })
      .catch(() => {
        // Ignore history fetch errors gracefully
      });
  }, [slug]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading, isOpen]);

  const sendMessage = useCallback(
    async (textToSend: string) => {
      const trimmed = textToSend.trim();
      if (!trimmed || isLoading) return;

      const activeSessionId = sessionId || getOrCreateSessionId(slug);
      if (!sessionId) setSessionId(activeSessionId);

      setErrorText(null);
      setInput("");
      const userMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        role: "user",
        content: trimmed,
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug,
            sessionId: activeSessionId,
            message: trimmed,
          }),
        });

        const data = (await res.json()) as {
          replyText?: string;
          handoffTriggered?: boolean;
          whatsappFallbackUrl?: string | null;
          error?: string;
        };

        if (!res.ok) {
          setErrorText(data.error || "Something went wrong. Please try again.");
          return;
        }

        const assistantMsg: ChatMessage = {
          id: `asst_${Date.now()}`,
          role: "assistant",
          content: data.replyText || "Thanks for your message!",
          handoffTriggered: data.handoffTriggered,
          whatsappFallbackUrl: data.whatsappFallbackUrl,
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch {
        setErrorText("Network error. Please check your connection and try again.");
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, sessionId, slug]
  );

  // Listen to page CTAs & service card clicks (`open-service-chat`)
  useEffect(() => {
    const handler = (event: Event) => {
      const customEvent = event as CustomEvent<{ prefill?: string; autoSend?: boolean }>;
      setIsOpen(true);
      setShowPromptBubble(false);
      if (customEvent.detail?.prefill) {
        if (customEvent.detail.autoSend) {
          void sendMessage(customEvent.detail.prefill);
        } else {
          setInput(customEvent.detail.prefill);
        }
      }
    };

    window.addEventListener("open-service-chat", handler);
    return () => window.removeEventListener("open-service-chat", handler);
  }, [sendMessage]);

  const lastUserQuestion = [...messages].reverse().find((m) => m.role === "user")?.content;
  const headerWhatsappUrl = buildWhatsAppLink(
    whatsappDisplayNumber,
    lastUserQuestion
      ? `Hi ${businessName}, continuing from your website chat: "${lastUserQuestion}"`
      : `Hi ${businessName}, I'd like to get a quick service quote.`
  );

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end sm:bottom-6 sm:right-6">
      {/* Chat Window */}
      {isOpen && (
        <div
          className="mb-3 flex h-[520px] max-h-[82vh] w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          role="dialog"
          aria-label={`${businessName} AI Quote Assistant`}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-4 py-3 text-white"
            style={{ backgroundColor: primaryColor }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 shrink-0" />
                <h2 className="truncate text-sm font-semibold">{businessName}</h2>
              </div>
              <p className="text-xs text-white/85">Instant AI Quote &amp; Support</p>
            </div>
            <div className="flex items-center gap-1.5">
              {headerWhatsappUrl && (
                <a
                  href={headerWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-white/25"
                  title="Continue this conversation on WhatsApp"
                >
                  <span>WhatsApp</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-full p-1 text-white/90 transition hover:bg-white/15 hover:text-white"
                aria-label="Close chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {/* Welcome message */}
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm">
                Hi! 👋 Welcome to <strong>{businessName}</strong>. Ask me for repair prices,
                turnaround times, warranty info, or our opening hours!
              </div>
            </div>

            {/* Starter quick-reply chips */}
            {messages.length === 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void sendMessage(chip)}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-100"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {/* Conversation turns */}
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                      isUser
                        ? "rounded-tr-sm text-white"
                        : "rounded-tl-sm border border-slate-200 bg-white text-slate-800"
                    }`}
                    style={isUser ? { backgroundColor: primaryColor } : undefined}
                  >
                    {renderFormattedText(msg.content)}
                  </div>

                  {msg.handoffTriggered && (msg.whatsappFallbackUrl || phoneNumber) && (
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {msg.whatsappFallbackUrl && (
                        <a
                          href={msg.whatsappFallbackUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-xs font-medium text-white shadow-sm hover:bg-emerald-700"
                        >
                          Continue on WhatsApp
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {phoneNumber && (
                        <a
                          href={`tel:${phoneNumber.replace(/[^\d+]/g, "")}`}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Call {phoneNumber}
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Typing Indicator */}
            {isLoading && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500 shadow-sm">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Checking pricing &amp; details…</span>
                </div>
              </div>
            )}

            {errorText && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {errorText}
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about prices, models, hours..."
              className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm transition hover:opacity-90 disabled:opacity-40"
              style={{ backgroundColor: primaryColor }}
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Subtle unread prompt bubble */}
      {!isOpen && showPromptBubble && (
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
            setShowPromptBubble(false);
          }}
          className="mb-2 flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 shadow-lg transition hover:scale-[1.02]"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <span>Need a quick quote?</span>
        </button>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          setShowPromptBubble(false);
        }}
        className="relative flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-offset-2"
        style={{ backgroundColor: primaryColor }}
        aria-label={isOpen ? "Close quote chat" : "Open instant quote chat"}
      >
        {isOpen ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {!isOpen && showPromptBubble && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white ring-2 ring-white">
            1
          </span>
        )}
      </button>
    </div>
  );
}
