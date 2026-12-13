"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Globe, Smartphone, PauseCircle, PlayCircle, User } from "lucide-react";
import { toggleConversationPauseAction } from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import type { Conversation, Message } from "@/types/database";

interface ChatLogsViewerProps {
  clientId: string;
  businessName: string;
  initialConversations: Conversation[];
  messagesByConversation: Record<string, Message[]>;
}

export function ChatLogsViewer({
  clientId,
  businessName,
  initialConversations,
  messagesByConversation,
}: ChatLogsViewerProps) {
  const [conversations, setConversations] = useState(initialConversations);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialConversations[0]?.id ?? null
  );
  const [channelFilter, setChannelFilter] = useState<"all" | "web" | "whatsapp">("all");
  const [isPending, startTransition] = useTransition();

  const filtered = conversations.filter((c) =>
    channelFilter === "all" ? true : c.channel === channelFilter
  );

  const selectedConv =
    filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? null;
  const selectedMessages = selectedConv
    ? messagesByConversation[selectedConv.id] ?? []
    : [];

  function handleTogglePause(conv: Conversation, nextPaused: boolean) {
    setConversations((prev) =>
      prev.map((c) => (c.id === conv.id ? { ...c, bot_paused: nextPaused } : c))
    );

    startTransition(async () => {
      await toggleConversationPauseAction(conv.id, clientId, nextPaused);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Link
            href={`/admin/clients/${clientId}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {businessName} — Chat Inbox
            </h1>
            <p className="text-xs text-slate-500">
              Monitor Web &amp; WhatsApp conversations and pause the AI bot for manual human takeover.
            </p>
          </div>
        </div>

        <div className="flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-medium">
          {(["all", "whatsapp", "web"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setChannelFilter(tab)}
              className={`rounded-md px-3 py-1.5 capitalize ${
                channelFilter === tab
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-sm text-slate-500">
          No conversations logged yet for this filter.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left pane: Conversation List */}
          <Card className="overflow-hidden lg:col-span-4">
            <div className="max-h-[620px] divide-y divide-slate-100 overflow-y-auto">
              {filtered.map((conv) => {
                const isSelected = selectedConv?.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    className={`flex w-full items-start justify-between gap-2 p-4 text-left transition ${
                      isSelected ? "bg-blue-50/70" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {conv.channel === "whatsapp" ? (
                          <Smartphone className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <Globe className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                        )}
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {conv.customer_name || conv.external_user_id}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {conv.channel === "whatsapp"
                          ? `WhatsApp • ${conv.external_user_id}`
                          : `Web Session • ${conv.external_user_id.slice(0, 12)}…`}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {new Date(conv.last_message_at).toLocaleString()}
                      </p>
                    </div>
                    {conv.bot_paused && (
                      <Badge variant="warning" className="shrink-0">
                        Human
                      </Badge>
                    )}
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Right pane: Message History + Pause Toggle */}
          <Card className="flex flex-col overflow-hidden lg:col-span-8">
            {selectedConv && (
              <>
                <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                      <User className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {selectedConv.customer_name || selectedConv.external_user_id}
                      </p>
                      <p className="text-xs text-slate-500">
                        Channel: <span className="uppercase">{selectedConv.channel}</span> • ID:{" "}
                        {selectedConv.external_user_id}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
                    <div className="text-right">
                      <p className="flex items-center gap-1 text-xs font-semibold text-slate-800">
                        {selectedConv.bot_paused ? (
                          <>
                            <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                            AI Bot Paused (Human Takeover)
                          </>
                        ) : (
                          <>
                            <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                            AI Bot Active
                          </>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {selectedConv.bot_paused
                          ? "Incoming messages logged without AI replies"
                          : "Toggle to reply manually"}
                      </p>
                    </div>
                    <Switch
                      disabled={isPending}
                      checked={selectedConv.bot_paused}
                      onCheckedChange={(checked) =>
                        handleTogglePause(selectedConv, checked)
                      }
                    />
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4 max-h-[540px]">
                  {selectedMessages.map((msg) => {
                    const isUser = msg.role === "user";
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isUser ? "items-start" : "items-end"}`}
                      >
                        <span className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          {msg.role === "user"
                            ? "Customer"
                            : msg.role === "human_agent"
                            ? "Human Agent"
                            : "AI Assistant"}
                        </span>
                        <div
                          className={`max-w-[82%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm shadow-xs ${
                            isUser
                              ? "rounded-tl-sm border border-slate-200 bg-white text-slate-800"
                              : "rounded-tr-sm bg-blue-600 text-white"
                          }`}
                        >
                          {msg.content}
                        </div>
                        <span className="mt-1 text-[10px] text-slate-400">
                          {new Date(msg.created_at).toLocaleTimeString()}
                          {msg.tokens_used > 0 ? ` • ${msg.tokens_used} tokens` : ""}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
