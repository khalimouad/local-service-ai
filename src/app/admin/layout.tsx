import React from "react";
import Link from "next/link";
import { Bot, LayoutDashboard, LogOut } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/admin";
import { signOutAction } from "@/app/admin/actions";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabaseReady = isSupabaseConfigured();
  let userEmail: string | null = supabaseReady ? null : "Demo Showcase Mode";

  if (supabaseReady) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      userEmail = user?.email ?? null;
    } catch {
      // Allow login page to render even if env vars are not yet configured
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {userEmail && (
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-6">
              <Link href="/admin" className="flex items-center gap-2 font-bold text-slate-900">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Bot className="h-5 w-5" />
                </div>
                <span>LocalService AI</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                  Admin
                </span>
              </Link>
              <nav className="hidden items-center gap-4 text-sm font-medium text-slate-600 sm:flex">
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 transition hover:text-slate-900"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Clients
                </Link>
              </nav>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 sm:inline">
                {userEmail}
              </span>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {supabaseReady ? "Sign out" : "Exit Demo"}
                </button>
              </form>
            </div>
          </div>
        </header>
      )}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
