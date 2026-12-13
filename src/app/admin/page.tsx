import Link from "next/link";
import {
  ExternalLink,
  MessageSquare,
  Settings2,
  CheckCircle2,
  PauseCircle,
  Smartphone,
} from "lucide-react";
import { getSupabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { demoListClients } from "@/lib/demoStore";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NewClientModal } from "@/components/admin/NewClientModal";
import type { Client } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  let clients: Client[] = [];
  let errorMsg: string | null = null;

  if (!isSupabaseAdminConfigured()) {
    clients = demoListClients();
  } else {
    const supabase = getSupabaseAdmin();
    const { data: clientsData, error } = await supabase
      .from("clients")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) errorMsg = error.message;
    clients = (clientsData ?? []) as unknown as Client[];
  }

  const totalMessages = clients.reduce((sum, c) => sum + c.monthly_messages_used, 0);
  const activeCount = clients.filter((c) => c.is_active).length;
  const whatsappConnectedCount = clients.filter((c) => Boolean(c.whatsapp_phone_number_id)).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Agency Clients Overview
          </h1>
          <p className="text-sm text-slate-500">
            Manage client websites, pricing menus, WhatsApp connections, and monthly AI quotas.
          </p>
        </div>
        <NewClientModal />
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Clients
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-slate-900">
              {activeCount} <span className="text-sm font-normal text-slate-400">/ {clients.length}</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              WhatsApp Connected
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-emerald-600">{whatsappConnectedCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Monthly AI Replies Used
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-blue-600">
              {totalMessages.toLocaleString()}
            </p>
          </CardContent>
        </Card>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Failed to load clients: {errorMsg}
        </div>
      )}

      {/* Client Cards List */}
      {clients.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-base font-semibold text-slate-800">No clients yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Click &ldquo;New Client&rdquo; above to launch your first local business site.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {clients.map((client) => {
            const pct =
              client.monthly_message_limit > 0
                ? Math.min(
                    100,
                    Math.round(
                      (client.monthly_messages_used / client.monthly_message_limit) * 100
                    )
                  )
                : 100;
            const isNearLimit = pct >= 85;

            return (
              <Card key={client.id} className="overflow-hidden transition hover:shadow-md">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: client.primary_color || "#2563EB" }}
                        />
                        <h2 className="truncate text-lg font-bold text-slate-900">
                          {client.business_name}
                        </h2>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        /s/{client.slug}
                        {client.industry ? ` • ${client.industry}` : ""}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      {client.is_active ? (
                        <Badge variant="success" className="gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="gap-1">
                          <PauseCircle className="h-3 w-3" />
                          Paused
                        </Badge>
                      )}
                      {client.whatsapp_phone_number_id ? (
                        <Badge variant="success" className="gap-1">
                          <Smartphone className="h-3 w-3" />
                          WhatsApp Live
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="gap-1">
                          <Smartphone className="h-3 w-3" />
                          Web Only
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Monthly Quota Usage Bar */}
                  <div className="mt-5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600">Monthly AI Quota</span>
                      <span
                        className={`font-semibold ${
                          isNearLimit ? "text-amber-600" : "text-slate-700"
                        }`}
                      >
                        {client.monthly_messages_used.toLocaleString()} /{" "}
                        {client.monthly_message_limit.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isNearLimit ? "bg-amber-500" : "bg-blue-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                    <Link
                      href={`/admin/clients/${client.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      Edit Site &amp; Pricing
                    </Link>
                    <Link
                      href={`/admin/clients/${client.id}/chats`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Chat Logs
                    </Link>
                    <Link
                      href={`/s/${client.slug}`}
                      target="_blank"
                      className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Live Site
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
