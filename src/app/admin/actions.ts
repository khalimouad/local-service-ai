"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getSupabaseAdmin,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/admin";
import {
  demoCreateClient,
  demoDeleteClient,
  demoDeleteFaq,
  demoDeleteReview,
  demoDeleteService,
  demoUpdateClient,
  demoUpdateConversation,
  demoUpsertFaq,
  demoUpsertReview,
  demoUpsertService,
} from "@/lib/demoStore";
import type { BusinessHours, PriceType } from "@/types/database";

async function requireAdmin() {
  if (!isSupabaseConfigured()) {
    return { id: "demo-admin", email: "demo@localservice.ai" };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("Unauthorized: Please sign in as an administrator.");
  }
  return user;
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
    redirect("/admin/login");
  }
  redirect("/");
}

export async function createClientAction(input: {
  business_name: string;
  slug: string;
  industry?: string;
  tagline?: string;
  phone_number?: string;
  whatsapp_display_number?: string;
  primary_color?: string;
}) {
  await requireAdmin();

  const normalizedSlug = input.slug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!normalizedSlug || !input.business_name.trim()) {
    return { error: "Business name and a valid URL slug are required." };
  }

  if (!isSupabaseAdminConfigured()) {
    const created = demoCreateClient({
      business_name: input.business_name.trim(),
      slug: normalizedSlug,
      industry: input.industry?.trim() || null,
      tagline: input.tagline?.trim() || null,
      phone_number: input.phone_number?.trim() || null,
      whatsapp_display_number:
        input.whatsapp_display_number?.replace(/[^\d]/g, "") || null,
      primary_color: input.primary_color || "#2563EB",
    });
    revalidatePath("/admin");
    return { id: created.id };
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("clients")
    .insert({
      business_name: input.business_name.trim(),
      slug: normalizedSlug,
      industry: input.industry?.trim() || null,
      tagline: input.tagline?.trim() || null,
      phone_number: input.phone_number?.trim() || null,
      whatsapp_display_number:
        input.whatsapp_display_number?.replace(/[^\d]/g, "") || null,
      primary_color: input.primary_color || "#2563EB",
      business_hours: {
        mon_fri: "9:00 AM - 6:00 PM",
        sat: "10:00 AM - 4:00 PM",
        sun: "Closed",
      },
    } as never)
    .select("id")
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/admin");
  return { id: (data as { id: string }).id };
}

export async function updateClientAction(
  clientId: string,
  updates: {
    business_name?: string;
    slug?: string;
    custom_domain?: string | null;
    tagline?: string | null;
    industry?: string | null;
    description?: string | null;
    logo_url?: string | null;
    hero_image_url?: string | null;
    primary_color?: string;
    phone_number?: string | null;
    whatsapp_display_number?: string | null;
    whatsapp_phone_number_id?: string | null;
    whatsapp_access_token?: string | null;
    address?: string | null;
    google_maps_embed_url?: string | null;
    business_hours?: BusinessHours;
    default_language?: string;
    ai_provider?: string | null;
    ai_model?: string | null;
    ai_api_key?: string | null;
    ai_tone?: string;
    custom_system_instructions?: string | null;
    is_active?: boolean;
    monthly_message_limit?: number;
  }
) {
  await requireAdmin();

  const cleanUpdates: Record<string, unknown> = { ...updates };
  if (typeof cleanUpdates.custom_domain === "string") {
    const trimmed = cleanUpdates.custom_domain.trim().toLowerCase().replace(/^www\./, "");
    cleanUpdates.custom_domain = trimmed || null;
  }
  if (typeof cleanUpdates.whatsapp_phone_number_id === "string") {
    cleanUpdates.whatsapp_phone_number_id =
      cleanUpdates.whatsapp_phone_number_id.trim() || null;
  }
  if (typeof cleanUpdates.whatsapp_access_token === "string") {
    cleanUpdates.whatsapp_access_token =
      cleanUpdates.whatsapp_access_token.trim() || null;
  }

  if (!isSupabaseAdminConfigured()) {
    demoUpdateClient(clientId, cleanUpdates);
    revalidatePath("/admin");
    revalidatePath(`/admin/clients/${clientId}`);
    if (updates.slug) revalidatePath(`/s/${updates.slug}`);
    return { ok: true };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("clients")
    .update(cleanUpdates as never)
    .eq("id", clientId);

  if (error) return { error: error.message };

  revalidatePath("/admin");
  revalidatePath(`/admin/clients/${clientId}`);
  if (updates.slug) revalidatePath(`/s/${updates.slug}`);
  return { ok: true };
}

export async function resetMonthlyUsageAction(clientId: string) {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    demoUpdateClient(clientId, { monthly_messages_used: 0 });
    revalidatePath("/admin");
    revalidatePath(`/admin/clients/${clientId}`);
    return { ok: true };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("clients")
    .update({ monthly_messages_used: 0 } as never)
    .eq("id", clientId);

  if (error) return { error: error.message };
  revalidatePath("/admin");
  revalidatePath(`/admin/clients/${clientId}`);
  return { ok: true };
}

export async function deleteClientAction(clientId: string) {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    demoDeleteClient(clientId);
    revalidatePath("/admin");
    return { ok: true };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("clients").delete().eq("id", clientId);
  if (error) return { error: error.message };
  revalidatePath("/admin");
  return { ok: true };
}

// --- Services CRUD ---

export async function upsertServiceAction(input: {
  id?: string;
  client_id: string;
  name: string;
  category?: string | null;
  description?: string | null;
  price_type: PriceType;
  price_min?: number | null;
  price_max?: number | null;
  currency?: string;
  turnaround_time?: string | null;
  warranty_info?: string | null;
  is_featured?: boolean;
  sort_order?: number;
}) {
  await requireAdmin();

  const payload = {
    client_id: input.client_id,
    name: input.name.trim(),
    category: input.category?.trim() || null,
    description: input.description?.trim() || null,
    price_type: input.price_type,
    price_min: input.price_type === "custom_quote" ? null : input.price_min ?? null,
    price_max: input.price_type === "range" ? input.price_max ?? null : null,
    currency: input.currency?.trim() || "USD",
    turnaround_time: input.turnaround_time?.trim() || null,
    warranty_info: input.warranty_info?.trim() || null,
    is_featured: Boolean(input.is_featured),
    sort_order: input.sort_order ?? 0,
  };

  if (!isSupabaseAdminConfigured()) {
    const data = demoUpsertService({ ...payload, id: input.id });
    revalidatePath(`/admin/clients/${input.client_id}`);
    return { data };
  }

  const supabase = getSupabaseAdmin();
  const query = input.id
    ? supabase.from("services").update(payload as never).eq("id", input.id).select("*").single()
    : supabase.from("services").insert(payload as never).select("*").single();

  const { data, error } = await query;
  if (error) return { error: error.message };

  revalidatePath(`/admin/clients/${input.client_id}`);
  return { data };
}

export async function deleteServiceAction(serviceId: string, clientId: string) {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    demoDeleteService(serviceId);
    revalidatePath(`/admin/clients/${clientId}`);
    return { ok: true };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("services").delete().eq("id", serviceId);
  if (error) return { error: error.message };
  revalidatePath(`/admin/clients/${clientId}`);
  return { ok: true };
}

// --- FAQs CRUD ---

export async function upsertFaqAction(input: {
  id?: string;
  client_id: string;
  question: string;
  answer: string;
}) {
  await requireAdmin();

  const payload = {
    client_id: input.client_id,
    question: input.question.trim(),
    answer: input.answer.trim(),
  };

  if (!isSupabaseAdminConfigured()) {
    const data = demoUpsertFaq({ ...payload, id: input.id });
    revalidatePath(`/admin/clients/${input.client_id}`);
    return { data };
  }

  const supabase = getSupabaseAdmin();
  const query = input.id
    ? supabase.from("faqs").update(payload as never).eq("id", input.id).select("*").single()
    : supabase.from("faqs").insert(payload as never).select("*").single();

  const { data, error } = await query;
  if (error) return { error: error.message };

  revalidatePath(`/admin/clients/${input.client_id}`);
  return { data };
}

export async function deleteFaqAction(faqId: string, clientId: string) {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    demoDeleteFaq(faqId);
    revalidatePath(`/admin/clients/${clientId}`);
    return { ok: true };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("faqs").delete().eq("id", faqId);
  if (error) return { error: error.message };
  revalidatePath(`/admin/clients/${clientId}`);
  return { ok: true };
}

// --- Reviews CRUD ---

export async function upsertReviewAction(input: {
  id?: string;
  client_id: string;
  author_name: string;
  rating: number;
  comment?: string | null;
  review_date?: string | null;
}) {
  await requireAdmin();

  const payload = {
    client_id: input.client_id,
    author_name: input.author_name.trim(),
    rating: Math.min(5, Math.max(1, Math.round(input.rating))),
    comment: input.comment?.trim() || null,
    review_date: input.review_date?.trim() || null,
  };

  if (!isSupabaseAdminConfigured()) {
    const data = demoUpsertReview({ ...payload, id: input.id });
    revalidatePath(`/admin/clients/${input.client_id}`);
    return { data };
  }

  const supabase = getSupabaseAdmin();
  const query = input.id
    ? supabase.from("reviews").update(payload as never).eq("id", input.id).select("*").single()
    : supabase.from("reviews").insert(payload as never).select("*").single();

  const { data, error } = await query;
  if (error) return { error: error.message };

  revalidatePath(`/admin/clients/${input.client_id}`);
  return { data };
}

export async function deleteReviewAction(reviewId: string, clientId: string) {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    demoDeleteReview(reviewId);
    revalidatePath(`/admin/clients/${clientId}`);
    return { ok: true };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("reviews").delete().eq("id", reviewId);
  if (error) return { error: error.message };
  revalidatePath(`/admin/clients/${clientId}`);
  return { ok: true };
}

// --- Conversation Human Takeover ---

export async function toggleConversationPauseAction(
  conversationId: string,
  clientId: string,
  paused: boolean
) {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    demoUpdateConversation(conversationId, {
      bot_paused: paused,
      bot_paused_until: paused
        ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        : null,
    });
    revalidatePath(`/admin/clients/${clientId}/chats`);
    return { ok: true };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("conversations")
    .update({
      bot_paused: paused,
      bot_paused_until: paused
        ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        : null,
    } as never)
    .eq("id", conversationId);

  if (error) return { error: error.message };
  revalidatePath(`/admin/clients/${clientId}/chats`);
  return { ok: true };
}
