import { notFound } from "next/navigation";
import { getSupabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { getConfiguredProvidersStatus } from "@/lib/ai/provider";
import {
  demoGetClientById,
  demoGetFaqs,
  demoGetReviews,
  demoGetServices,
} from "@/lib/demoStore";
import { ClientEditor } from "@/components/admin/ClientEditor";
import type { Client, Faq, Review, Service } from "@/types/database";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminClientDetailPage({ params }: PageProps) {
  const { id } = await params;
  const configuredProviders = getConfiguredProvidersStatus();

  if (!isSupabaseAdminConfigured()) {
    const client = demoGetClientById(id);
    if (!client) notFound();

    return (
      <ClientEditor
        client={client}
        initialServices={demoGetServices(id)}
        initialFaqs={demoGetFaqs(id)}
        initialReviews={demoGetReviews(id)}
        configuredProviders={configuredProviders}
      />
    );
  }

  const supabase = getSupabaseAdmin();

  const { data: clientData } = await supabase
    .from("clients")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!clientData) {
    notFound();
  }

  const [servicesRes, faqsRes, reviewsRes] = await Promise.all([
    supabase
      .from("services")
      .select("*")
      .eq("client_id", id)
      .order("sort_order", { ascending: true }),
    supabase.from("faqs").select("*").eq("client_id", id),
    supabase.from("reviews").select("*").eq("client_id", id),
  ]);

  return (
    <ClientEditor
      client={clientData as unknown as Client}
      initialServices={(servicesRes.data ?? []) as unknown as Service[]}
      initialFaqs={(faqsRes.data ?? []) as unknown as Faq[]}
      initialReviews={(reviewsRes.data ?? []) as unknown as Review[]}
      configuredProviders={configuredProviders}
    />
  );
}
