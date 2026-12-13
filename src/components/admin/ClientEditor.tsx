"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  MessageSquare,
  Save,
  Plus,
  Trash2,
  Send,
  Loader2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Sparkles,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  updateClientAction,
  resetMonthlyUsageAction,
  upsertServiceAction,
  deleteServiceAction,
  upsertFaqAction,
  deleteFaqAction,
  upsertReviewAction,
  deleteReviewAction,
} from "@/app/admin/actions";
import { formatServicePrice } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Client, Faq, PriceType, Review, Service } from "@/types/database";
import { PROVIDER_MODEL_OPTIONS, type AIProviderId } from "@/lib/ai/provider";

interface ClientEditorProps {
  client: Client;
  initialServices: Service[];
  initialFaqs: Faq[];
  initialReviews: Review[];
  configuredProviders: Record<Exclude<AIProviderId, "auto">, boolean>;
}

export function ClientEditor({
  client,
  initialServices,
  initialFaqs,
  initialReviews,
  configuredProviders,
}: ClientEditorProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<string | null>(null);

  // --- General & Branding State ---
  const [businessName, setBusinessName] = useState(client.business_name);
  const [slug, setSlug] = useState(client.slug);
  const [customDomain, setCustomDomain] = useState(client.custom_domain || "");
  const [industry, setIndustry] = useState(client.industry || "");
  const [tagline, setTagline] = useState(client.tagline || "");
  const [description, setDescription] = useState(client.description || "");
  const [primaryColor, setPrimaryColor] = useState(client.primary_color || "#2563EB");
  const [logoUrl, setLogoUrl] = useState(client.logo_url || "");
  const [heroImageUrl, setHeroImageUrl] = useState(client.hero_image_url || "");
  const [phoneNumber, setPhoneNumber] = useState(client.phone_number || "");
  const [whatsappDisplayNumber, setWhatsappDisplayNumber] = useState(
    client.whatsapp_display_number || ""
  );
  const [address, setAddress] = useState(client.address || "");
  const [mapsUrl, setMapsUrl] = useState(client.google_maps_embed_url || "");
  const [isActive, setIsActive] = useState(client.is_active);
  const [hoursJson, setHoursJson] = useState(
    JSON.stringify(client.business_hours || {}, null, 2)
  );

  // --- AI & WhatsApp State ---
  const [defaultLanguage, setDefaultLanguage] = useState(client.default_language || "en");
  const [aiProvider, setAiProvider] = useState<AIProviderId>(
    (client.ai_provider as AIProviderId) || "auto"
  );
  const [aiModel, setAiModel] = useState(client.ai_model || "");
  const [aiApiKey, setAiApiKey] = useState(client.ai_api_key || "");
  const [showApiKey, setShowApiKey] = useState(false);
  const [aiTone, setAiTone] = useState(client.ai_tone || "");
  const [customInstructions, setCustomInstructions] = useState(
    client.custom_system_instructions || ""
  );
  const [monthlyLimit, setMonthlyLimit] = useState(String(client.monthly_message_limit));
  const [waPhoneNumberId, setWaPhoneNumberId] = useState(
    client.whatsapp_phone_number_id || ""
  );
  const [waAccessToken, setWaAccessToken] = useState(client.whatsapp_access_token || "");

  // --- Services State ---
  const [services, setServices] = useState<Service[]>(initialServices);
  const [svcName, setSvcName] = useState("");
  const [svcCategory, setSvcCategory] = useState("General Services");
  const [svcDescription, setSvcDescription] = useState("");
  const [svcPriceType, setSvcPriceType] = useState<PriceType>("fixed");
  const [svcPriceMin, setSvcPriceMin] = useState("");
  const [svcPriceMax, setSvcPriceMax] = useState("");
  const [svcCurrency, setSvcCurrency] = useState("USD");
  const [svcTurnaround, setSvcTurnaround] = useState("");
  const [svcWarranty, setSvcWarranty] = useState("");
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);

  // --- FAQs & Reviews State ---
  const [faqs, setFaqs] = useState<Faq[]>(initialFaqs);
  const [faqQuestion, setFaqQuestion] = useState("");
  const [faqAnswer, setFaqAnswer] = useState("");

  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [revAuthor, setRevAuthor] = useState("");
  const [revRating, setRevRating] = useState("5");
  const [revDate, setRevDate] = useState("1 week ago");
  const [revComment, setRevComment] = useState("");

  // --- Simulator State ---
  const [simChannel, setSimChannel] = useState<"web" | "whatsapp">("web");
  const [simInput, setSimInput] = useState("");
  const [simLoading, setSimLoading] = useState(false);
  const [simMessages, setSimMessages] = useState<
    Array<{
      role: "user" | "assistant";
      content: string;
      handoff?: boolean;
      providerUsed?: string;
      modelUsed?: string;
    }>
  >([]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  function handleSaveGeneral(e: React.FormEvent) {
    e.preventDefault();
    let parsedHours: Record<string, string> = {};
    try {
      parsedHours = JSON.parse(hoursJson || "{}") as Record<string, string>;
    } catch {
      showToast("Error: Business Hours must be valid JSON.");
      return;
    }

    startTransition(async () => {
      const res = await updateClientAction(client.id, {
        business_name: businessName,
        slug,
        custom_domain: customDomain || null,
        industry: industry || null,
        tagline: tagline || null,
        description: description || null,
        primary_color: primaryColor,
        logo_url: logoUrl || null,
        hero_image_url: heroImageUrl || null,
        phone_number: phoneNumber || null,
        whatsapp_display_number: whatsappDisplayNumber.replace(/[^\d]/g, "") || null,
        address: address || null,
        google_maps_embed_url: mapsUrl || null,
        business_hours: parsedHours,
        is_active: isActive,
      });
      if (res.error) showToast(`Error: ${res.error}`);
      else {
        showToast("General settings saved!");
        router.refresh();
      }
    });
  }

  function handleSaveAiWhatsapp(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateClientAction(client.id, {
        default_language: defaultLanguage,
        ai_provider: aiProvider,
        ai_model: aiModel.trim() || null,
        ai_api_key: aiApiKey.trim() || null,
        ai_tone: aiTone,
        custom_system_instructions: customInstructions || null,
        monthly_message_limit: Math.max(0, Number(monthlyLimit) || 1500),
        whatsapp_phone_number_id: waPhoneNumberId || null,
        whatsapp_access_token: waAccessToken || null,
      });
      if (res.error) showToast(`Error: ${res.error}`);
      else {
        showToast("AI & WhatsApp configuration saved!");
        router.refresh();
      }
    });
  }

  function handleResetUsage() {
    startTransition(async () => {
      const res = await resetMonthlyUsageAction(client.id);
      if (res.error) showToast(`Error: ${res.error}`);
      else {
        showToast("Monthly usage counter reset to 0.");
        router.refresh();
      }
    });
  }

  function startEditService(svc: Service) {
    setEditingServiceId(svc.id);
    setSvcName(svc.name);
    setSvcCategory(svc.category || "");
    setSvcDescription(svc.description || "");
    setSvcPriceType(svc.price_type);
    setSvcPriceMin(svc.price_min !== null ? String(svc.price_min) : "");
    setSvcPriceMax(svc.price_max !== null ? String(svc.price_max) : "");
    setSvcCurrency(svc.currency || "USD");
    setSvcTurnaround(svc.turnaround_time || "");
    setSvcWarranty(svc.warranty_info || "");
  }

  function clearServiceForm() {
    setEditingServiceId(null);
    setSvcName("");
    setSvcDescription("");
    setSvcPriceType("fixed");
    setSvcPriceMin("");
    setSvcPriceMax("");
    setSvcTurnaround("");
    setSvcWarranty("");
  }

  function handleSaveService(e: React.FormEvent) {
    e.preventDefault();
    if (!svcName.trim()) return;

    startTransition(async () => {
      const sortOrder = editingServiceId
        ? services.find((s) => s.id === editingServiceId)?.sort_order ?? 0
        : services.length + 1;

      const res = await upsertServiceAction({
        id: editingServiceId ?? undefined,
        client_id: client.id,
        name: svcName,
        category: svcCategory,
        description: svcDescription,
        price_type: svcPriceType,
        price_min: svcPriceMin ? Number(svcPriceMin) : null,
        price_max: svcPriceMax ? Number(svcPriceMax) : null,
        currency: svcCurrency,
        turnaround_time: svcTurnaround,
        warranty_info: svcWarranty,
        sort_order: sortOrder,
      });

      if (res.error) {
        showToast(`Error: ${res.error}`);
        return;
      }

      const saved = res.data as unknown as Service;
      if (editingServiceId) {
        setServices((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
        showToast("Service updated! Website & AI replies updated immediately.");
      } else {
        setServices((prev) => [...prev, saved]);
        showToast("Service added! Website & AI replies updated immediately.");
      }
      clearServiceForm();
    });
  }

  function handleDeleteService(id: string) {
    startTransition(async () => {
      const res = await deleteServiceAction(id, client.id);
      if (res.error) showToast(`Error: ${res.error}`);
      else {
        setServices((prev) => prev.filter((s) => s.id !== id));
        showToast("Service deleted.");
      }
    });
  }

  function handleMoveService(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= services.length) return;
    const updated = [...services];
    const [moved] = updated.splice(index, 1);
    updated.splice(target, 0, moved);
    const reindexed = updated.map((s, idx) => ({ ...s, sort_order: idx + 1 }));
    setServices(reindexed);

    startTransition(async () => {
      await Promise.all([
        upsertServiceAction({
          id: reindexed[index].id,
          client_id: client.id,
          name: reindexed[index].name,
          category: reindexed[index].category,
          description: reindexed[index].description,
          price_type: reindexed[index].price_type,
          price_min: reindexed[index].price_min,
          price_max: reindexed[index].price_max,
          currency: reindexed[index].currency,
          turnaround_time: reindexed[index].turnaround_time,
          warranty_info: reindexed[index].warranty_info,
          sort_order: reindexed[index].sort_order,
        }),
        upsertServiceAction({
          id: reindexed[target].id,
          client_id: client.id,
          name: reindexed[target].name,
          category: reindexed[target].category,
          description: reindexed[target].description,
          price_type: reindexed[target].price_type,
          price_min: reindexed[target].price_min,
          price_max: reindexed[target].price_max,
          currency: reindexed[target].currency,
          turnaround_time: reindexed[target].turnaround_time,
          warranty_info: reindexed[target].warranty_info,
          sort_order: reindexed[target].sort_order,
        }),
      ]);
    });
  }

  function handleAddFaq(e: React.FormEvent) {
    e.preventDefault();
    if (!faqQuestion.trim() || !faqAnswer.trim()) return;

    startTransition(async () => {
      const res = await upsertFaqAction({
        client_id: client.id,
        question: faqQuestion,
        answer: faqAnswer,
      });
      if (res.error) showToast(`Error: ${res.error}`);
      else {
        setFaqs((prev) => [...prev, res.data as unknown as Faq]);
        setFaqQuestion("");
        setFaqAnswer("");
        showToast("FAQ added.");
      }
    });
  }

  function handleDeleteFaq(id: string) {
    startTransition(async () => {
      const res = await deleteFaqAction(id, client.id);
      if (res.error) showToast(`Error: ${res.error}`);
      else setFaqs((prev) => prev.filter((f) => f.id !== id));
    });
  }

  function handleAddReview(e: React.FormEvent) {
    e.preventDefault();
    if (!revAuthor.trim()) return;

    startTransition(async () => {
      const res = await upsertReviewAction({
        client_id: client.id,
        author_name: revAuthor,
        rating: Number(revRating) || 5,
        review_date: revDate,
        comment: revComment,
      });
      if (res.error) showToast(`Error: ${res.error}`);
      else {
        setReviews((prev) => [...prev, res.data as unknown as Review]);
        setRevAuthor("");
        setRevComment("");
        showToast("Review added.");
      }
    });
  }

  function handleDeleteReview(id: string) {
    startTransition(async () => {
      const res = await deleteReviewAction(id, client.id);
      if (res.error) showToast(`Error: ${res.error}`);
      else setReviews((prev) => prev.filter((r) => r.id !== id));
    });
  }

  async function handleSimulateSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = simInput.trim();
    if (!trimmed || simLoading) return;

    setSimInput("");
    setSimMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setSimLoading(true);

    try {
      const res = await fetch("/api/admin/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: client.id,
          channel: simChannel,
          message: trimmed,
        }),
      });
      const data = (await res.json()) as {
        replyText?: string;
        handoffTriggered?: boolean;
        providerUsed?: string;
        modelUsed?: string;
        error?: string;
      };

      setSimMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.replyText || data.error || "No reply returned.",
          handoff: data.handoffTriggered,
          providerUsed: data.providerUsed,
          modelUsed: data.modelUsed,
        },
      ]);
    } catch {
      setSimMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Error connecting to simulator endpoint." },
      ]);
    } finally {
      setSimLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{businessName}</h1>
            <p className="text-xs text-slate-500">Client ID: {client.id}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/admin/clients/${client.id}/chats`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <MessageSquare className="h-4 w-4" />
            Inbox &amp; Chat Logs
          </Link>
          <Link
            href={`/s/${slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Live Storefront
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-800">
          {toast}
        </div>
      )}

      <Tabs defaultValue="general">
        <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
          <TabsTrigger value="general">General &amp; Branding</TabsTrigger>
          <TabsTrigger value="services">Services &amp; Pricing ({services.length})</TabsTrigger>
          <TabsTrigger value="faqs">FAQs &amp; Reviews</TabsTrigger>
          <TabsTrigger value="ai">AI &amp; WhatsApp</TabsTrigger>
        </TabsList>

        {/* TAB 1: GENERAL & BRANDING */}
        <TabsContent value="general">
          <Card>
            <CardHeader>
              <CardTitle>General &amp; Branding</CardTitle>
              <CardDescription>
                Control the client&apos;s public storefront branding, contact info, map embed, and master kill switch.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveGeneral} className="space-y-5">
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Master Status (Website &amp; AI Bot)
                    </p>
                    <p className="text-xs text-slate-500">
                      Turn off to immediately pause this client&apos;s website and automated replies.
                    </p>
                  </div>
                  <Switch checked={isActive} onCheckedChange={setIsActive} />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Business Name</Label>
                    <Input
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>URL Slug (/s/[slug])</Label>
                    <Input required value={slug} onChange={(e) => setSlug(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Custom Domain (optional)</Label>
                    <Input
                      placeholder="repair.myshop.com"
                      value={customDomain}
                      onChange={(e) => setCustomDomain(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Industry</Label>
                    <Input value={industry} onChange={(e) => setIndustry(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Primary Brand Color</Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 p-1"
                      />
                      <Input
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Tagline / Hero Headline</Label>
                  <Input value={tagline} onChange={(e) => setTagline(e.target.value)} />
                </div>

                <div className="space-y-1.5">
                  <Label>Business Description</Label>
                  <Textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Logo URL</Label>
                    <Input
                      placeholder="https://..."
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Hero Photo URL</Label>
                    <Input
                      placeholder="https://..."
                      value={heroImageUrl}
                      onChange={(e) => setHeroImageUrl(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Phone Number (Click-to-Call)</Label>
                    <Input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>WhatsApp Display Number (E.164 digits without +)</Label>
                    <Input
                      placeholder="15552348910"
                      value={whatsappDisplayNumber}
                      onChange={(e) => setWhatsappDisplayNumber(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Shop Address</Label>
                    <Input value={address} onChange={(e) => setAddress(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Google Maps Embed URL</Label>
                    <Input
                      placeholder="https://www.google.com/maps/embed?pb=..."
                      value={mapsUrl}
                      onChange={(e) => setMapsUrl(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Business Hours (JSON)</Label>
                  <Textarea
                    rows={4}
                    className="font-mono text-xs"
                    value={hoursJson}
                    onChange={(e) => setHoursJson(e.target.value)}
                  />
                </div>

                <Button type="submit" disabled={isPending}>
                  <Save className="h-4 w-4" />
                  Save General Settings
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: SERVICES & PRICING */}
        <TabsContent value="services" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>
                {editingServiceId ? "Edit Service" : "Add New Service"}
              </CardTitle>
              <CardDescription>
                Changes saved here immediately update both the public website and the AI chatbot&apos;s pricing table.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveService} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Service Name *</Label>
                    <Input
                      required
                      placeholder="iPhone 15 Screen Replacement"
                      value={svcName}
                      onChange={(e) => setSvcName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Category</Label>
                    <Input
                      placeholder="Phone Repair"
                      value={svcCategory}
                      onChange={(e) => setSvcCategory(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label>Price Type</Label>
                    <select
                      value={svcPriceType}
                      onChange={(e) => setSvcPriceType(e.target.value as PriceType)}
                      className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="fixed">Fixed Price</option>
                      <option value="starting_at">Starting At</option>
                      <option value="range">Price Range</option>
                      <option value="custom_quote">Custom Quote</option>
                    </select>
                  </div>
                  {svcPriceType !== "custom_quote" && (
                    <div className="space-y-1.5">
                      <Label>{svcPriceType === "range" ? "Min Price" : "Price"}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="99"
                        value={svcPriceMin}
                        onChange={(e) => setSvcPriceMin(e.target.value)}
                      />
                    </div>
                  )}
                  {svcPriceType === "range" && (
                    <div className="space-y-1.5">
                      <Label>Max Price</Label>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="149"
                        value={svcPriceMax}
                        onChange={(e) => setSvcPriceMax(e.target.value)}
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label>Currency</Label>
                    <Input
                      placeholder="USD"
                      value={svcCurrency}
                      onChange={(e) => setSvcCurrency(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Turnaround Time</Label>
                    <Input
                      placeholder="45 minutes"
                      value={svcTurnaround}
                      onChange={(e) => setSvcTurnaround(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Warranty Info</Label>
                    <Input
                      placeholder="90-day warranty"
                      value={svcWarranty}
                      onChange={(e) => setSvcWarranty(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Short Description</Label>
                  <Textarea
                    rows={2}
                    placeholder="OEM-grade replacement with calibration..."
                    value={svcDescription}
                    onChange={(e) => setSvcDescription(e.target.value)}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Button type="submit" disabled={isPending}>
                    <Plus className="h-4 w-4" />
                    {editingServiceId ? "Update Service" : "Add Service"}
                  </Button>
                  {editingServiceId && (
                    <Button type="button" variant="outline" onClick={clearServiceForm}>
                      Cancel Edit
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Current Service Catalog</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {services.length === 0 ? (
                <p className="py-4 text-sm text-slate-500">No services added yet.</p>
              ) : (
                services.map((svc, idx) => (
                  <div
                    key={svc.id}
                    className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">{svc.name}</span>
                        <Badge variant="secondary">{svc.category || "Services"}</Badge>
                        <Badge variant="default">{formatServicePrice(svc)}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {[svc.turnaround_time, svc.warranty_info, svc.description]
                          .filter(Boolean)
                          .join(" • ")}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleMoveService(idx, -1)}
                        disabled={idx === 0 || isPending}
                        aria-label="Move up"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleMoveService(idx, 1)}
                        disabled={idx === services.length - 1 || isPending}
                        aria-label="Move down"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => startEditService(svc)}
                      >
                        Edit
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                        onClick={() => handleDeleteService(svc.id)}
                        aria-label="Delete service"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: FAQS & REVIEWS */}
        <TabsContent value="faqs" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* FAQs */}
          <Card>
            <CardHeader>
              <CardTitle>FAQs ({faqs.length})</CardTitle>
              <CardDescription>
                Injected directly into the AI assistant&apos;s knowledge base and shown on the site.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleAddFaq} className="space-y-3 rounded-xl bg-slate-50 p-4">
                <Input
                  required
                  placeholder="Question (e.g., Do I need an appointment?)"
                  value={faqQuestion}
                  onChange={(e) => setFaqQuestion(e.target.value)}
                />
                <Textarea
                  required
                  rows={2}
                  placeholder="Answer..."
                  value={faqAnswer}
                  onChange={(e) => setFaqAnswer(e.target.value)}
                />
                <Button type="submit" size="sm" disabled={isPending}>
                  <Plus className="h-4 w-4" /> Add FAQ
                </Button>
              </form>

              <div className="space-y-3">
                {faqs.map((faq) => (
                  <div
                    key={faq.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{faq.question}</p>
                      <p className="mt-1 text-xs text-slate-600">{faq.answer}</p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="shrink-0 text-red-600 hover:bg-red-50"
                      onClick={() => handleDeleteFaq(faq.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Reviews */}
          <Card>
            <CardHeader>
              <CardTitle>Customer Reviews ({reviews.length})</CardTitle>
              <CardDescription>Displayed as verified testimonials on the storefront.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleAddReview} className="space-y-3 rounded-xl bg-slate-50 p-4">
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    required
                    className="col-span-2"
                    placeholder="Customer Name"
                    value={revAuthor}
                    onChange={(e) => setRevAuthor(e.target.value)}
                  />
                  <Input
                    type="number"
                    min={1}
                    max={5}
                    value={revRating}
                    onChange={(e) => setRevRating(e.target.value)}
                  />
                </div>
                <Input
                  placeholder="Date label (e.g., 2 weeks ago)"
                  value={revDate}
                  onChange={(e) => setRevDate(e.target.value)}
                />
                <Textarea
                  rows={2}
                  placeholder="Review comment..."
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                />
                <Button type="submit" size="sm" disabled={isPending}>
                  <Plus className="h-4 w-4" /> Add Review
                </Button>
              </form>

              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {rev.author_name} • {"★".repeat(rev.rating)}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">{rev.comment}</p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="shrink-0 text-red-600 hover:bg-red-50"
                      onClick={() => handleDeleteReview(rev.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: AI & WHATSAPP + LIVE SIMULATOR */}
        <TabsContent value="ai" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>AI Prompt &amp; WhatsApp Cloud API</CardTitle>
              <CardDescription>
                Configure personality, monthly quotas, and Meta Phone Number ID routing.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveAiWhatsapp} className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-sm font-semibold text-slate-900">
                      AI Provider &amp; Model
                    </Label>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {(
                        [
                          ["deepseek", "DeepSeek"],
                          ["openai", "OpenAI"],
                          ["anthropic", "Claude"],
                          ["gemini", "Gemini"],
                        ] as const
                      ).map(([key, label]) => (
                        <span
                          key={key}
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            configuredProviders[key]
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-200 text-slate-500"
                          }`}
                        >
                          {label}: {configuredProviders[key] ? "Ready" : "No Key"}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Provider</Label>
                      <select
                        value={aiProvider}
                        onChange={(e) => {
                          const next = e.target.value as AIProviderId;
                          setAiProvider(next);
                          if (next === "auto") {
                            setAiModel("");
                          } else {
                            setAiModel(PROVIDER_MODEL_OPTIONS[next][0]?.value || "");
                          }
                        }}
                        className="flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm"
                      >
                        <option value="auto">Auto (First Configured Key)</option>
                        <option value="deepseek">DeepSeek</option>
                        <option value="openai">OpenAI (GPT)</option>
                        <option value="anthropic">Claude (Anthropic)</option>
                        <option value="gemini">Google Gemini</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Model</Label>
                      {aiProvider !== "auto" ? (
                        <select
                          value={
                            PROVIDER_MODEL_OPTIONS[aiProvider].some(
                              (m) => m.value === aiModel
                            )
                              ? aiModel
                              : "__custom__"
                          }
                          onChange={(e) => {
                            if (e.target.value !== "__custom__") {
                              setAiModel(e.target.value);
                            }
                          }}
                          className="flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm"
                        >
                          {PROVIDER_MODEL_OPTIONS[aiProvider].map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                          <option value="__custom__">Custom Model ID…</option>
                        </select>
                      ) : (
                        <Input
                          disabled
                          value="Automatic default model"
                          className="bg-slate-100 text-slate-500"
                        />
                      )}
                    </div>
                  </div>

                  {aiProvider !== "auto" && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs text-slate-600">
                          Active Model ID (editable)
                        </Label>
                        <Input
                          value={aiModel}
                          onChange={(e) => setAiModel(e.target.value)}
                          placeholder={PROVIDER_MODEL_OPTIONS[aiProvider][0]?.value}
                          className="bg-white font-mono text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-slate-600">
                          API Key (optional — overrides server env)
                        </Label>
                        <div className="relative flex items-center">
                          <Input
                            type={showApiKey ? "text" : "password"}
                            value={aiApiKey}
                            onChange={(e) => setAiApiKey(e.target.value)}
                            placeholder={
                              configuredProviders[aiProvider]
                                ? "Using server env key (paste to override)"
                                : "Paste your API key here..."
                            }
                            className="bg-white pr-9 font-mono text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => setShowApiKey((v) => !v)}
                            className="absolute right-2.5 text-slate-400 hover:text-slate-700"
                            aria-label={showApiKey ? "Hide API key" : "Show API key"}
                          >
                            {showApiKey ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Default Language</Label>
                    <Input
                      placeholder="en"
                      value={defaultLanguage}
                      onChange={(e) => setDefaultLanguage(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Monthly Message Quota</Label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        value={monthlyLimit}
                        onChange={(e) => setMonthlyLimit(e.target.value)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={handleResetUsage}
                        title="Reset monthly_messages_used to 0"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </Button>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Currently used: {client.monthly_messages_used} messages this month.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>AI Tone</Label>
                  <Input
                    value={aiTone}
                    onChange={(e) => setAiTone(e.target.value)}
                    placeholder="friendly, concise, professional"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Custom System Instructions (optional)</Label>
                  <Textarea
                    rows={3}
                    placeholder="e.g., Always remind walk-in customers that parking is free in the back lot."
                    value={customInstructions}
                    onChange={(e) => setCustomInstructions(e.target.value)}
                  />
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <p className="mb-3 text-sm font-semibold text-slate-900">
                    Meta WhatsApp Cloud API Routing
                  </p>
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label>WhatsApp Phone Number ID</Label>
                      <Input
                        placeholder="e.g. 109876543210123"
                        value={waPhoneNumberId}
                        onChange={(e) => setWaPhoneNumberId(e.target.value)}
                      />
                      <p className="text-[11px] text-slate-500">
                        Copied from Meta Developers &gt; WhatsApp &gt; API Setup. Routes incoming webhooks to this client.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Per-Client Access Token (optional)</Label>
                      <Input
                        type="password"
                        placeholder="Leave blank to use master WHATSAPP_DEFAULT_ACCESS_TOKEN"
                        value={waAccessToken}
                        onChange={(e) => setWaAccessToken(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <Button type="submit" disabled={isPending}>
                  <Save className="h-4 w-4" />
                  Save AI &amp; WhatsApp Settings
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Embedded Live Test Chat Simulator */}
          <Card className="flex flex-col lg:col-span-5">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-1.5 text-base">
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  Test Chat Simulator
                </CardTitle>
                <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setSimChannel("web")}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      simChannel === "web" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    Web
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimChannel("whatsapp")}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      simChannel === "whatsapp"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    WhatsApp
                  </button>
                </div>
              </div>
              <CardDescription>
                Test live pricing accuracy and multilingual replies without consuming monthly quota.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col">
              <div className="mb-3 flex-1 space-y-2.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 min-h-[280px] max-h-[380px]">
                {simMessages.length === 0 && (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Try asking: &ldquo;How much for an iPhone 15 screen?&rdquo; or &ldquo;Salam, bchhal screen dyal iPhone 13?&rdquo;
                  </p>
                )}
                {simMessages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[88%] whitespace-pre-wrap rounded-xl px-3 py-2 text-xs leading-relaxed ${
                        m.role === "user"
                          ? "bg-blue-600 text-white"
                          : "border border-slate-200 bg-white text-slate-800"
                      }`}
                    >
                      {m.content}
                    </div>
                    {m.role === "assistant" && m.providerUsed && (
                      <span className="mt-1 text-[10px] font-medium text-slate-400">
                        Powered by {m.providerUsed}
                        {m.modelUsed ? ` (${m.modelUsed})` : ""}
                      </span>
                    )}
                    {m.handoff && (
                      <span className="mt-0.5 text-[10px] font-semibold text-amber-600">
                        ⚡ Human handoff signal triggered
                      </span>
                    )}
                  </div>
                ))}
                {simLoading && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Generating simulated {simChannel} reply…
                  </div>
                )}
              </div>

              <form onSubmit={handleSimulateSend} className="flex gap-2">
                <Input
                  placeholder={`Test a ${simChannel} customer message...`}
                  value={simInput}
                  onChange={(e) => setSimInput(e.target.value)}
                  disabled={simLoading}
                />
                <Button type="submit" size="icon" disabled={simLoading || !simInput.trim()}>
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
