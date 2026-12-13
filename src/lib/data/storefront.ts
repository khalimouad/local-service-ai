import { getSupabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import {
  demoGetClientByCustomDomain,
  demoGetClientBySlug,
  demoGetFaqs,
  demoGetReviews,
  demoGetServices,
} from "@/lib/demoStore";
import type { ClientStorefrontData, Faq, PublicClient, Review, Service } from "@/types/database";

const PUBLIC_CLIENT_COLUMNS = [
  "id",
  "slug",
  "custom_domain",
  "business_name",
  "tagline",
  "industry",
  "description",
  "logo_url",
  "hero_image_url",
  "primary_color",
  "phone_number",
  "whatsapp_display_number",
  "address",
  "google_maps_embed_url",
  "business_hours",
  "default_language",
  "is_active",
].join(", ");

export async function getStorefrontBySlug(slug: string): Promise<ClientStorefrontData | null> {
  if (!isSupabaseAdminConfigured()) {
    const client = demoGetClientBySlug(slug, true);
    if (!client) return null;

    const publicClient: PublicClient = {
      id: client.id,
      slug: client.slug,
      custom_domain: client.custom_domain,
      business_name: client.business_name,
      tagline: client.tagline,
      industry: client.industry,
      description: client.description,
      logo_url: client.logo_url,
      hero_image_url: client.hero_image_url,
      primary_color: client.primary_color,
      phone_number: client.phone_number,
      whatsapp_display_number: client.whatsapp_display_number,
      address: client.address,
      google_maps_embed_url: client.google_maps_embed_url,
      business_hours: client.business_hours,
      default_language: client.default_language,
      is_active: client.is_active,
    };

    return {
      client: publicClient,
      services: demoGetServices(client.id),
      faqs: demoGetFaqs(client.id),
      reviews: demoGetReviews(client.id),
    };
  }

  const supabase = getSupabaseAdmin();

  const { data: clientData, error } = await supabase
    .from("clients")
    .select(PUBLIC_CLIENT_COLUMNS)
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !clientData) return null;
  const client = clientData as unknown as PublicClient;

  const [servicesRes, faqsRes, reviewsRes] = await Promise.all([
    supabase
      .from("services")
      .select("*")
      .eq("client_id", client.id)
      .order("sort_order", { ascending: true }),
    supabase.from("faqs").select("*").eq("client_id", client.id),
    supabase.from("reviews").select("*").eq("client_id", client.id),
  ]);

  return {
    client,
    services: (servicesRes.data ?? []) as unknown as Service[],
    faqs: (faqsRes.data ?? []) as unknown as Faq[],
    reviews: (reviewsRes.data ?? []) as unknown as Review[],
  };
}

export async function getSlugByCustomDomain(hostname: string): Promise<string | null> {
  if (!isSupabaseAdminConfigured()) {
    return demoGetClientByCustomDomain(hostname)?.slug ?? null;
  }

  const supabase = getSupabaseAdmin();
  const normalized = hostname.toLowerCase().replace(/^www\./, "");

  const { data } = await supabase
    .from("clients")
    .select("slug")
    .eq("custom_domain", normalized)
    .eq("is_active", true)
    .maybeSingle();

  return (data as { slug: string } | null)?.slug ?? null;
}
