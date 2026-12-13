import fs from "fs";
import path from "path";
import crypto from "crypto";
import seedData from "@/data/demo-db.json";
import type {
  ChatChannel,
  Client,
  Conversation,
  Faq,
  Message,
  MessageRole,
  Review,
  Service,
} from "@/types/database";

export interface DemoDatabase {
  clients: Client[];
  services: Service[];
  faqs: Faq[];
  reviews: Review[];
  conversations: Conversation[];
  messages: Message[];
}

const RUNTIME_DEMO_PATH = path.join("/tmp", "local-service-ai-demo.json");

let memoryCache: DemoDatabase | null = null;

function cloneSeed(): DemoDatabase {
  return JSON.parse(JSON.stringify(seedData)) as DemoDatabase;
}

export function readDemoDb(): DemoDatabase {
  if (memoryCache) return memoryCache;

  try {
    if (fs.existsSync(RUNTIME_DEMO_PATH)) {
      const raw = fs.readFileSync(RUNTIME_DEMO_PATH, "utf8");
      memoryCache = JSON.parse(raw) as DemoDatabase;
      return memoryCache;
    }
  } catch {
    // Fall back to bundled seed JSON if /tmp read fails
  }

  memoryCache = cloneSeed();
  return memoryCache;
}

export function writeDemoDb(db: DemoDatabase): void {
  memoryCache = db;
  try {
    fs.writeFileSync(RUNTIME_DEMO_PATH, JSON.stringify(db, null, 2), "utf8");
  } catch {
    // Keep in-memory cache if filesystem is read-only
  }
}

export function demoUuid(): string {
  return crypto.randomUUID();
}

// --- Client helpers ---
export function demoListClients(): Client[] {
  const db = readDemoDb();
  return [...db.clients].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export function demoGetClientById(id: string): Client | null {
  return readDemoDb().clients.find((c) => c.id === id) ?? null;
}

export function demoGetClientBySlug(slug: string, onlyActive = false): Client | null {
  return (
    readDemoDb().clients.find(
      (c) => c.slug === slug && (!onlyActive || c.is_active)
    ) ?? null
  );
}

export function demoGetClientByCustomDomain(hostname: string): Client | null {
  const normalized = hostname.toLowerCase().replace(/^www\./, "");
  return (
    readDemoDb().clients.find(
      (c) => c.is_active && c.custom_domain?.toLowerCase() === normalized
    ) ?? null
  );
}

export function demoGetClientByWhatsAppPhoneId(phoneNumberId: string): Client | null {
  return (
    readDemoDb().clients.find(
      (c) => c.whatsapp_phone_number_id === phoneNumberId
    ) ?? null
  );
}

export function demoCreateClient(input: Partial<Client> & { business_name: string; slug: string }): Client {
  const db = readDemoDb();
  const now = new Date().toISOString();
  const client: Client = {
    id: demoUuid(),
    slug: input.slug,
    custom_domain: input.custom_domain ?? null,
    business_name: input.business_name,
    tagline: input.tagline ?? null,
    industry: input.industry ?? null,
    description: input.description ?? null,
    logo_url: input.logo_url ?? null,
    hero_image_url: input.hero_image_url ?? null,
    primary_color: input.primary_color || "#2563EB",
    phone_number: input.phone_number ?? null,
    whatsapp_display_number: input.whatsapp_display_number ?? null,
    whatsapp_phone_number_id: input.whatsapp_phone_number_id ?? null,
    whatsapp_access_token: input.whatsapp_access_token ?? null,
    address: input.address ?? null,
    google_maps_embed_url: input.google_maps_embed_url ?? null,
    business_hours: input.business_hours ?? {
      mon_fri: "9:00 AM - 6:00 PM",
      sat: "10:00 AM - 4:00 PM",
      sun: "Closed",
    },
    default_language: input.default_language || "en",
    ai_provider: input.ai_provider || "auto",
    ai_model: input.ai_model ?? null,
    ai_tone: input.ai_tone || "friendly, concise, professional",
    custom_system_instructions: input.custom_system_instructions ?? null,
    is_active: input.is_active ?? true,
    monthly_message_limit: input.monthly_message_limit ?? 1500,
    monthly_messages_used: input.monthly_messages_used ?? 0,
    created_at: now,
    updated_at: now,
  };
  db.clients.push(client);
  writeDemoDb(db);
  return client;
}

export function demoUpdateClient(id: string, updates: Partial<Client>): Client | null {
  const db = readDemoDb();
  const idx = db.clients.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  db.clients[idx] = {
    ...db.clients[idx],
    ...updates,
    updated_at: new Date().toISOString(),
  };
  writeDemoDb(db);
  return db.clients[idx];
}

export function demoDeleteClient(id: string): void {
  const db = readDemoDb();
  db.clients = db.clients.filter((c) => c.id !== id);
  db.services = db.services.filter((s) => s.client_id !== id);
  db.faqs = db.faqs.filter((f) => f.client_id !== id);
  db.reviews = db.reviews.filter((r) => r.client_id !== id);
  db.conversations = db.conversations.filter((c) => c.client_id !== id);
  db.messages = db.messages.filter((m) => m.client_id !== id);
  writeDemoDb(db);
}

// --- Services, FAQs, Reviews ---
export function demoGetServices(clientId: string): Service[] {
  return readDemoDb()
    .services.filter((s) => s.client_id === clientId)
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function demoUpsertService(input: Omit<Service, "id"> & { id?: string }): Service {
  const db = readDemoDb();
  if (input.id) {
    const idx = db.services.findIndex((s) => s.id === input.id);
    if (idx !== -1) {
      db.services[idx] = { ...db.services[idx], ...input, id: input.id };
      writeDemoDb(db);
      return db.services[idx];
    }
  }
  const created: Service = { ...input, id: input.id || demoUuid() };
  db.services.push(created);
  writeDemoDb(db);
  return created;
}

export function demoDeleteService(serviceId: string): void {
  const db = readDemoDb();
  db.services = db.services.filter((s) => s.id !== serviceId);
  writeDemoDb(db);
}

export function demoGetFaqs(clientId: string): Faq[] {
  return readDemoDb().faqs.filter((f) => f.client_id === clientId);
}

export function demoUpsertFaq(input: Omit<Faq, "id"> & { id?: string }): Faq {
  const db = readDemoDb();
  if (input.id) {
    const idx = db.faqs.findIndex((f) => f.id === input.id);
    if (idx !== -1) {
      db.faqs[idx] = { ...db.faqs[idx], ...input, id: input.id };
      writeDemoDb(db);
      return db.faqs[idx];
    }
  }
  const created: Faq = { ...input, id: input.id || demoUuid() };
  db.faqs.push(created);
  writeDemoDb(db);
  return created;
}

export function demoDeleteFaq(faqId: string): void {
  const db = readDemoDb();
  db.faqs = db.faqs.filter((f) => f.id !== faqId);
  writeDemoDb(db);
}

export function demoGetReviews(clientId: string): Review[] {
  return readDemoDb().reviews.filter((r) => r.client_id === clientId);
}

export function demoUpsertReview(input: Omit<Review, "id"> & { id?: string }): Review {
  const db = readDemoDb();
  if (input.id) {
    const idx = db.reviews.findIndex((r) => r.id === input.id);
    if (idx !== -1) {
      db.reviews[idx] = { ...db.reviews[idx], ...input, id: input.id };
      writeDemoDb(db);
      return db.reviews[idx];
    }
  }
  const created: Review = { ...input, id: input.id || demoUuid() };
  db.reviews.push(created);
  writeDemoDb(db);
  return created;
}

export function demoDeleteReview(reviewId: string): void {
  const db = readDemoDb();
  db.reviews = db.reviews.filter((r) => r.id !== reviewId);
  writeDemoDb(db);
}

// --- Conversations & Messages ---
export function demoListConversations(clientId: string): Conversation[] {
  return readDemoDb()
    .conversations.filter((c) => c.client_id === clientId)
    .sort(
      (a, b) =>
        new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
    );
}

export function demoGetConversation(
  clientId: string,
  channel: ChatChannel,
  externalUserId: string
): Conversation | null {
  return (
    readDemoDb().conversations.find(
      (c) =>
        c.client_id === clientId &&
        c.channel === channel &&
        c.external_user_id === externalUserId
    ) ?? null
  );
}

export function demoUpsertConversation(params: {
  clientId: string;
  channel: ChatChannel;
  externalUserId: string;
  customerName?: string | null;
}): Conversation {
  const db = readDemoDb();
  const existing = db.conversations.find(
    (c) =>
      c.client_id === params.clientId &&
      c.channel === params.channel &&
      c.external_user_id === params.externalUserId
  );

  if (existing) {
    if (params.customerName && !existing.customer_name) {
      existing.customer_name = params.customerName;
      writeDemoDb(db);
    }
    return existing;
  }

  const now = new Date().toISOString();
  const created: Conversation = {
    id: demoUuid(),
    client_id: params.clientId,
    channel: params.channel,
    external_user_id: params.externalUserId,
    customer_name: params.customerName ?? null,
    bot_paused: false,
    bot_paused_until: null,
    last_message_at: now,
    created_at: now,
  };
  db.conversations.push(created);
  writeDemoDb(db);
  return created;
}

export function demoUpdateConversation(
  conversationId: string,
  updates: Partial<Conversation>
): void {
  const db = readDemoDb();
  const conv = db.conversations.find((c) => c.id === conversationId);
  if (!conv) return;
  Object.assign(conv, updates);
  writeDemoDb(db);
}

export function demoFindMessageByExternalId(externalMessageId: string): Message | null {
  return (
    readDemoDb().messages.find((m) => m.external_message_id === externalMessageId) ??
    null
  );
}

export function demoGetMessagesByConversation(conversationId: string): Message[] {
  return readDemoDb()
    .messages.filter((m) => m.conversation_id === conversationId)
    .sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
}

export function demoGetMessagesByClient(clientId: string): Message[] {
  return readDemoDb()
    .messages.filter((m) => m.client_id === clientId)
    .sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
}

export function demoAppendMessages(
  items: Array<{
    conversation_id: string;
    client_id: string;
    role: MessageRole;
    content: string;
    external_message_id?: string | null;
    tokens_used?: number;
  }>
): void {
  const db = readDemoDb();
  const now = Date.now();
  items.forEach((item, idx) => {
    db.messages.push({
      id: demoUuid(),
      conversation_id: item.conversation_id,
      client_id: item.client_id,
      role: item.role,
      content: item.content,
      external_message_id: item.external_message_id ?? null,
      tokens_used: item.tokens_used ?? 0,
      created_at: new Date(now + idx).toISOString(),
    });
  });
  writeDemoDb(db);
}

export function demoIncrementClientUsage(clientId: string, amount = 1): void {
  const db = readDemoDb();
  const client = db.clients.find((c) => c.id === clientId);
  if (!client) return;
  client.monthly_messages_used += amount;
  writeDemoDb(db);
}
