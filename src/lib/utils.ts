import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Service } from "@/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

export function formatServicePrice(service: Pick<Service, "price_type" | "price_min" | "price_max" | "currency">): string {
  const currency = service.currency || "USD";

  switch (service.price_type) {
    case "fixed":
      return service.price_min !== null ? formatCurrency(Number(service.price_min), currency) : "Custom Quote";
    case "starting_at":
      return service.price_min !== null ? `From ${formatCurrency(Number(service.price_min), currency)}` : "Custom Quote";
    case "range":
      if (service.price_min !== null && service.price_max !== null) {
        return `${formatCurrency(Number(service.price_min), currency)} – ${formatCurrency(Number(service.price_max), currency)}`;
      }
      if (service.price_min !== null) {
        return `From ${formatCurrency(Number(service.price_min), currency)}`;
      }
      return "Custom Quote";
    case "custom_quote":
    default:
      return "Custom Quote";
  }
}

export function buildWhatsAppLink(whatsappDisplayNumber: string | null | undefined, message?: string): string | null {
  if (!whatsappDisplayNumber) return null;
  const cleaned = whatsappDisplayNumber.replace(/[^\d]/g, "");
  if (!cleaned) return null;
  const base = `https://wa.me/${cleaned}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

export function formatBusinessHoursLabel(key: string): string {
  const labels: Record<string, string> = {
    mon_fri: "Mon – Fri",
    mon: "Monday",
    tue: "Tuesday",
    wed: "Wednesday",
    thu: "Thursday",
    fri: "Friday",
    sat: "Saturday",
    sun: "Sunday",
    holidays: "Holidays",
  };
  return labels[key.toLowerCase()] ?? key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
