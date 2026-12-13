"use client";

import React from "react";
import {
  Phone,
  MessageSquare,
  Clock,
  ShieldCheck,
  Wrench,
  MapPin,
  Star,
  Sparkles,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";
import { ChatWidget } from "@/components/ChatWidget";
import {
  buildWhatsAppLink,
  formatBusinessHoursLabel,
  formatServicePrice,
} from "@/lib/utils";
import type { ClientStorefrontData, Service } from "@/types/database";

function triggerChat(prefill?: string, autoSend = false) {
  window.dispatchEvent(
    new CustomEvent("open-service-chat", {
      detail: { prefill, autoSend },
    })
  );
}

export function StorefrontView({ data }: { data: ClientStorefrontData }) {
  const { client, services, faqs, reviews } = data;
  const primaryColor = client.primary_color || "#2563EB";

  // Group services by category
  const groupedServices = services.reduce<Record<string, Service[]>>((acc, service) => {
    const cat = service.category?.trim() || "Services";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(service);
    return acc;
  }, {});

  const whatsappHeroLink = buildWhatsAppLink(
    client.whatsapp_display_number,
    `Hi ${client.business_name}, I'd like to ask about a service quote.`
  );

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : "5.0";

  const hoursEntries = Object.entries(client.business_hours || {});

  return (
    <div
      className="min-h-screen bg-slate-50 text-slate-900"
      style={{ "--brand-primary": primaryColor } as React.CSSProperties}
    >
      {/* 1. Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <a href="#" className="flex items-center gap-2.5">
            {client.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={client.logo_url}
                alt={client.business_name}
                className="h-9 w-9 rounded-lg object-cover"
              />
            ) : (
              <div
                className="flex h-9 w-9 items-center justify-center rounded-lg text-white shadow-sm"
                style={{ backgroundColor: primaryColor }}
              >
                <Wrench className="h-5 w-5" />
              </div>
            )}
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-slate-900">
                {client.business_name}
              </span>
              {client.industry && (
                <span className="hidden text-xs text-slate-500 sm:block">{client.industry}</span>
              )}
            </div>
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#services" className="transition hover:text-slate-900">
              Services
            </a>
            {reviews.length > 0 && (
              <a href="#reviews" className="transition hover:text-slate-900">
                Reviews
              </a>
            )}
            <a href="#location" className="transition hover:text-slate-900">
              Location &amp; Hours
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {client.phone_number && (
              <a
                href={`tel:${client.phone_number.replace(/[^\d+]/g, "")}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 sm:text-sm"
              >
                <Phone className="h-4 w-4" style={{ color: primaryColor }} />
                <span className="hidden sm:inline">{client.phone_number}</span>
                <span className="sm:hidden">Call</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => triggerChat()}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-90 sm:text-sm"
              style={{ backgroundColor: primaryColor }}
            >
              <Sparkles className="h-4 w-4" />
              <span>Get Instant Quote</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1 text-xs font-medium text-slate-700">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: primaryColor }}
              />
              <span>{client.industry || "Trusted Local Service"}</span>
              {reviews.length > 0 && (
                <span className="ml-1 flex items-center gap-1 border-l border-slate-300 pl-2 font-semibold text-slate-900">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {avgRating} ({reviews.length} reviews)
                </span>
              )}
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12]">
              {client.tagline || client.business_name}
            </h1>

            {client.description && (
              <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                {client.description}
              </p>
            )}

            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <button
                type="button"
                onClick={() => triggerChat()}
                className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-semibold text-white shadow-md transition hover:opacity-95"
                style={{ backgroundColor: primaryColor }}
              >
                <Sparkles className="h-5 w-5" />
                <span>Ask AI for Instant Price</span>
              </button>

              {whatsappHeroLink && (
                <a
                  href={whatsappHeroLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-emerald-600 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <MessageSquare className="h-5 w-5" />
                  <span>Message on WhatsApp</span>
                </a>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            {client.hero_image_url ? (
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={client.hero_image_url}
                  alt={client.business_name}
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            ) : (
              <div
                className="flex aspect-[4/3] flex-col items-center justify-center rounded-2xl p-8 text-center text-white shadow-lg"
                style={{ backgroundColor: primaryColor }}
              >
                <Wrench className="mb-3 h-12 w-12 opacity-90" />
                <p className="text-xl font-bold">{client.business_name}</p>
                <p className="mt-1 text-sm text-white/85">
                  Fast, transparent local service — get a quote in seconds.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. Why Choose Us / Trust Bar */}
      <section className="border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-8 sm:grid-cols-3 sm:px-6">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-6 w-6 shrink-0 text-sky-400" />
            <div>
              <h3 className="text-sm font-semibold">Fast Turnaround</h3>
              <p className="mt-0.5 text-xs text-slate-300">
                Most common jobs completed same-day — often while you wait.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold">Warranty Backed</h3>
              <p className="mt-0.5 text-xs text-slate-300">
                Upfront transparent pricing backed by our shop parts &amp; labor warranty.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold">Local Technicians</h3>
              <p className="mt-0.5 text-xs text-slate-300">
                Experienced local pros ready to answer questions on web or WhatsApp.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Services Grid */}
      <section id="services" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p
              className="text-xs font-bold uppercase tracking-wider"
              style={{ color: primaryColor }}
            >
              Transparent Service Menu
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Services &amp; Pricing
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Click any service to ask our AI assistant for instant details, availability, or a custom quote.
            </p>
          </div>
        </div>

        <div className="space-y-10">
          {Object.entries(groupedServices).map(([category, items]) => (
            <div key={category}>
              <h3 className="mb-4 text-lg font-semibold text-slate-800">{category}</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((service) => (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() =>
                      triggerChat(`Hi, how much is ${service.name}?`, true)
                    }
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="text-base font-semibold text-slate-900 group-hover:underline">
                          {service.name}
                        </h4>
                        <span
                          className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold text-white"
                          style={{ backgroundColor: primaryColor }}
                        >
                          {formatServicePrice(service)}
                        </span>
                      </div>
                      {service.description && (
                        <p className="mt-2 text-sm leading-relaxed text-slate-600">
                          {service.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                        {service.turnaround_time && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                            <Clock className="h-3 w-3" />
                            {service.turnaround_time}
                          </span>
                        )}
                        {service.warranty_info && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                            <ShieldCheck className="h-3 w-3" />
                            {service.warranty_info}
                          </span>
                        )}
                      </div>
                      <span
                        className="inline-flex items-center text-xs font-semibold"
                        style={{ color: primaryColor }}
                      >
                        Ask AI
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Optional FAQs Section */}
      {faqs.length > 0 && (
        <section className="border-t border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Frequently Asked Questions
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              {faqs.map((faq) => (
                <div
                  key={faq.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-5"
                >
                  <h3 className="text-sm font-semibold text-slate-900">{faq.question}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{faq.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. Customer Reviews */}
      {reviews.length > 0 && (
        <section id="reviews" className="border-t border-slate-200 bg-slate-50">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
            <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: primaryColor }}
                >
                  Verified Local Feedback
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  Customer Reviews
                </h2>
              </div>
              <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold shadow-sm">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                <span>{avgRating} out of 5</span>
                <span className="font-normal text-slate-500">({reviews.length} reviews)</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {reviews.map((review) => (
                <div
                  key={review.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white"
                        style={{ backgroundColor: primaryColor }}
                      >
                        {review.author_name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {review.author_name}
                        </p>
                        {review.review_date && (
                          <p className="text-xs text-slate-500">{review.review_date}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5" aria-label={`${review.rating} stars`}>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-4 w-4 ${
                            i < review.rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-slate-200"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  {review.comment && (
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">
                      &ldquo;{review.comment}&rdquo;
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 6. Location & Hours */}
      <section id="location" className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="space-y-6 lg:col-span-5">
            <div>
              <p
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: primaryColor }}
              >
                Visit Our Shop
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                Location &amp; Business Hours
              </h2>
            </div>

            {client.address && (
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0" style={{ color: primaryColor }} />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Address</p>
                  <p className="mt-0.5 text-sm text-slate-600">{client.address}</p>
                </div>
              </div>
            )}

            {client.phone_number && (
              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-5 w-5 shrink-0" style={{ color: primaryColor }} />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Phone</p>
                  <a
                    href={`tel:${client.phone_number.replace(/[^\d+]/g, "")}`}
                    className="mt-0.5 block text-sm font-medium hover:underline"
                    style={{ color: primaryColor }}
                  >
                    {client.phone_number}
                  </a>
                </div>
              </div>
            )}

            {hoursEntries.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Opening Hours
                </p>
                <dl className="divide-y divide-slate-200/70 text-sm">
                  {hoursEntries.map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between py-2">
                      <dt className="font-medium text-slate-700">
                        {formatBusinessHoursLabel(key)}
                      </dt>
                      <dd className="text-slate-600">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            {client.google_maps_embed_url ? (
              <div className="h-[360px] overflow-hidden rounded-2xl border border-slate-200 shadow-sm lg:h-full lg:min-h-[380px]">
                <iframe
                  src={client.google_maps_embed_url}
                  title={`${client.business_name} Map`}
                  className="h-full w-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="flex h-[300px] items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
                Map embed not configured yet.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-slate-900 py-8 text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs sm:flex-row sm:px-6">
          <p>
            © {new Date().getFullYear()} {client.business_name}. All rights reserved.
          </p>
          <p>Instant quotes powered by AI across Web &amp; WhatsApp.</p>
        </div>
      </footer>

      {/* 7. Floating Web Chat Widget */}
      <ChatWidget
        slug={client.slug}
        businessName={client.business_name}
        primaryColor={primaryColor}
        whatsappDisplayNumber={client.whatsapp_display_number}
        phoneNumber={client.phone_number}
      />
    </div>
  );
}
