import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PLATFORM_HOSTS = new Set(["localhost", "127.0.0.1"]);

function isCustomDomainHost(host: string): boolean {
  const hostname = host.split(":")[0].toLowerCase();
  if (PLATFORM_HOSTS.has(hostname)) return false;
  if (hostname.endsWith(".vercel.app")) return false;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    try {
      const appHost = new URL(appUrl).hostname.toLowerCase();
      if (hostname === appHost || hostname === `www.${appHost}`) return false;
    } catch {
      // ignore invalid URL
    }
  }
  return true;
}

async function lookupSlugForCustomDomain(host: string): Promise<string | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return null;

  const normalized = host.split(":")[0].toLowerCase().replace(/^www\./, "");
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/public_clients?custom_domain=eq.${encodeURIComponent(normalized)}&select=slug&limit=1`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        next: { revalidate: 60 },
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ slug?: string }>;
    return rows[0]?.slug ?? null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Admin route authentication guard
  if (pathname.startsWith("/admin") && !pathname.startsWith("/admin/login")) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && anonKey) {
      let response = NextResponse.next({ request });

      const supabase = createServerClient(supabaseUrl, anonKey, {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet: Array<{ name: string; value: string; options?: Record<string, unknown> }>) {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
            response = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            );
          },
        },
      });

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        const loginUrl = request.nextUrl.clone();
        loginUrl.pathname = "/admin/login";
        loginUrl.searchParams.set("next", pathname);
        return NextResponse.redirect(loginUrl);
      }

      return response;
    }
  }

  // 2. Custom domain multi-tenant rewrite (maps custom domain root -> /s/[slug])
  const host = request.headers.get("host") || "";
  if (
    host &&
    isCustomDomainHost(host) &&
    !pathname.startsWith("/api") &&
    !pathname.startsWith("/admin") &&
    !pathname.startsWith("/s/") &&
    !pathname.startsWith("/_next")
  ) {
    const slug = await lookupSlugForCustomDomain(host);
    if (slug) {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = `/s/${slug}${pathname === "/" ? "" : pathname}`;
      return NextResponse.rewrite(rewriteUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
