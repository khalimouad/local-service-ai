import Link from "next/link";
import { ArrowRight, Bot, Globe, MessageSquare, ShieldCheck, Wrench } from "lucide-react";
import { getSupabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { demoListClients } from "@/lib/demoStore";
import type { PublicClient } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let activeClients: Pick<PublicClient, "id" | "slug" | "business_name" | "industry" | "tagline">[] = [];

  if (!isSupabaseAdminConfigured()) {
    activeClients = demoListClients()
      .filter((c) => c.is_active)
      .slice(0, 6)
      .map(({ id, slug, business_name, industry, tagline }) => ({
        id,
        slug,
        business_name,
        industry,
        tagline,
      }));
  } else {
    try {
      const supabase = getSupabaseAdmin();
      const { data } = await supabase
        .from("clients")
        .select("id, slug, business_name, industry, tagline")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(6);
      activeClients = (data ?? []) as typeof activeClients;
    } catch {
      // Gracefully fall back if DB is not seeded yet
    }
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Bot className="h-5 w-5" />
            </div>
            <span>LocalService AI</span>
          </div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            <span>Admin Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="max-w-3xl space-y-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            Multi-Tenant Agency Platform
          </span>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Local Service Websites &amp; Dual-Channel AI Quote Assistants
          </h1>
          <p className="text-lg leading-relaxed text-slate-600">
            Onboard local repair shops, mechanics, and home service businesses in minutes.
            One centralized pricing database powers both their mobile-first website chat widget
            and their official WhatsApp Cloud API bot.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              Open Agency Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/s/fixpro-electronics"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
            >
              View Demo Shop (FixPro)
            </Link>
          </div>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <Globe className="h-6 w-6 text-blue-600" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Instant Multi-Tenant Sites
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Serve every client at <code className="rounded bg-slate-100 px-1">/s/[slug]</code> or
              map custom domains with dynamic branding, SEO, and LocalBusiness JSON-LD.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <MessageSquare className="h-6 w-6 text-emerald-600" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Web Chat + WhatsApp Cloud API
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              A single shared AI brain enforces strict pricing accuracy, multilingual replies,
              and human takeover across both channels.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <ShieldCheck className="h-6 w-6 text-indigo-600" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Centralized Quota &amp; Logs
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Manage pricing, FAQs, monthly message quotas, live bot simulations, and human
              takeover from one protected Admin Dashboard.
            </p>
          </div>
        </div>

        {activeClients.length > 0 && (
          <div className="mt-16">
            <h2 className="text-xl font-bold text-slate-900">Active Client Storefronts</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {activeClients.map((c) => (
                <Link
                  key={c.id}
                  href={`/s/${c.slug}`}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center gap-2 text-blue-600">
                      <Wrench className="h-4 w-4" />
                      <span className="text-xs font-semibold uppercase tracking-wide">
                        {c.industry || "Local Service"}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-bold text-slate-900 group-hover:text-blue-600">
                      {c.business_name}
                    </h3>
                    {c.tagline && (
                      <p className="mt-1 line-clamp-2 text-sm text-slate-600">{c.tagline}</p>
                    )}
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                    Visit /s/{c.slug} <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
