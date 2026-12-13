import { z } from "zod";
import { getSupabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import {
  demoAppendMessages,
  demoFindMessageByExternalId,
  demoGetClientById,
  demoGetFaqs,
  demoGetMessagesByConversation,
  demoGetServices,
  demoIncrementClientUsage,
  demoUpdateConversation,
  demoUpsertConversation,
} from "@/lib/demoStore";
import { getAIProvider, type ConversationTurn } from "@/lib/ai/provider";
import { buildWhatsAppLink, formatBusinessHoursLabel, formatServicePrice } from "@/lib/utils";
import type { ChatChannel, Client, Conversation, Faq, Message, Service } from "@/types/database";

export const incomingMessageSchema = z.object({
  clientId: z.string().uuid(),
  channel: z.enum(["web", "whatsapp"]),
  externalUserId: z.string().min(1).max(200),
  userMessage: z.string().min(1).max(2000),
  externalMessageId: z.string().min(1).max(255).optional(),
  customerName: z.string().max(120).optional(),
  /** When true (e.g. Admin Test Simulator), skips incrementing monthly quota and does not pause WhatsApp bot */
  isSimulation: z.boolean().optional(),
});

export type IncomingMessageInput = z.infer<typeof incomingMessageSchema>;

export interface ProcessMessageResult {
  replyText: string | null;
  handoffTriggered: boolean;
  whatsappFallbackUrl: string | null;
  conversationId: string | null;
  providerUsed?: string;
  modelUsed?: string;
  skipped?: boolean;
  skipReason?: "duplicate" | "bot_paused";
}

function buildSystemPrompt(params: {
  client: Client;
  services: Service[];
  faqs: Faq[];
  channel: ChatChannel;
}): string {
  const { client, services, faqs, channel } = params;

  const serviceLines =
    services.length > 0
      ? services
          .map((s) => {
            const price = formatServicePrice(s);
            const details = [
              s.category ? `Category: ${s.category}` : null,
              `Price: ${price}`,
              s.turnaround_time ? `Turnaround: ${s.turnaround_time}` : null,
              s.warranty_info ? `Warranty: ${s.warranty_info}` : null,
              s.description ? `Details: ${s.description}` : null,
            ]
              .filter(Boolean)
              .join(" | ");
            return `- ${s.name}: ${details}`;
          })
          .join("\n")
      : "- No services listed yet. Ask the customer for their model and issue so a technician can provide a custom quote.";

  const faqLines =
    faqs.length > 0
      ? faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join("\n\n")
      : "No FAQs provided.";

  const hoursEntries = Object.entries(client.business_hours || {});
  const hoursText =
    hoursEntries.length > 0
      ? hoursEntries
          .map(([k, v]) => `- ${formatBusinessHoursLabel(k)}: ${v}`)
          .join("\n")
      : "Not specified — ask the customer to call or message for current hours.";

  const channelFormattingRule =
    channel === "whatsapp"
      ? `CHANNEL: WhatsApp
- Keep replies short, scannable, and mobile-friendly (ideally 2–5 short lines).
- Use WhatsApp formatting ONLY: *bold* for emphasis and simple line breaks or bullet points (• or -).
- NEVER use Markdown links like [text](url) or headings like ###.`
      : `CHANNEL: Web Chat
- Keep replies concise, helpful, and easy to scan.
- Concise Markdown (bold, bullet lists) is allowed.`;

  return `You are the helpful customer service and pricing assistant for ${client.business_name}${client.industry ? ` (${client.industry})` : ""}.

TONE & STYLE:
${client.ai_tone || "friendly, concise, professional"}

STRICT RULES (NON-NEGOTIABLE):
1. STRICT PRICING ACCURACY: ONLY quote prices explicitly listed in the SERVICE & PRICING TABLE below. NEVER invent, guess, estimate, or discount prices that are not listed.
2. CUSTOM QUOTE HANDLING: If the customer asks about an item, device model, or issue NOT in the Service & Pricing table (or marked "Custom Quote"), politely ask for:
   (1) The exact item/device model, and
   (2) A brief description of the issue,
   and let them know a technician will review and confirm the exact quote. Set requestHumanHandoff to true when they have provided details or clearly need a custom quote from a technician.
3. MULTILINGUAL SUPPORT: Automatically detect and reply in the exact language or dialect the customer uses (e.g., English, Arabic, Moroccan Darija, French, Spanish). If unclear, default to "${client.default_language || "en"}".
4. NO E-COMMERCE: This is a local service business. Do not mention shopping carts, checkout links, or online payments.
5. HUMAN HANDOFF DETECTION: If the customer explicitly asks to speak to a human, manager, owner, or technician, OR needs a complex custom quote, set requestHumanHandoff to true and include a brief handoffReason.
6. ${channelFormattingRule}

BUSINESS PROFILE:
- Name: ${client.business_name}
- Tagline: ${client.tagline || "N/A"}
- Address: ${client.address || "N/A"}
- Phone: ${client.phone_number || "N/A"}
- Business Hours:
${hoursText}

SERVICE & PRICING TABLE:
${serviceLines}

FREQUENTLY ASKED QUESTIONS:
${faqLines}
${client.custom_system_instructions ? `\nADDITIONAL SHOP INSTRUCTIONS:\n${client.custom_system_instructions}` : ""}`;
}

function buildFallbackContactMessage(client: Client): string {
  const parts: string[] = [
    `Thanks for contacting ${client.business_name}! Our automated assistant is currently unavailable.`,
  ];
  if (client.phone_number) {
    parts.push(`Please call us directly at ${client.phone_number}`);
  }
  if (client.whatsapp_display_number) {
    parts.push(`or message us on WhatsApp.`);
  }
  return parts.join(" ");
}

/**
 * Channel-agnostic AI chat brain shared across Web Widget and WhatsApp Cloud API.
 * Uses Supabase when configured, or falls back to the file-backed demoStore.
 */
export async function processIncomingMessage(
  rawInput: IncomingMessageInput
): Promise<ProcessMessageResult> {
  const input = incomingMessageSchema.parse(rawInput);
  const useSupabase = isSupabaseAdminConfigured();

  if (!useSupabase) {
    if (input.externalMessageId) {
      const existing = demoFindMessageByExternalId(input.externalMessageId);
      if (existing) {
        return {
          replyText: null,
          handoffTriggered: false,
          whatsappFallbackUrl: null,
          conversationId: existing.conversation_id,
          skipped: true,
          skipReason: "duplicate",
        };
      }
    }

    const client = demoGetClientById(input.clientId);
    if (!client) throw new Error(`Client not found for id=${input.clientId}`);

    const whatsappFallbackUrl = buildWhatsAppLink(
      client.whatsapp_display_number,
      `Hi ${client.business_name}, I have a question: ${input.userMessage.slice(0, 200)}`
    );

    if (
      !input.isSimulation &&
      (!client.is_active || client.monthly_messages_used >= client.monthly_message_limit)
    ) {
      return {
        replyText: buildFallbackContactMessage(client),
        handoffTriggered: true,
        whatsappFallbackUrl,
        conversationId: null,
      };
    }

    let conversation: Conversation | null = null;
    if (!input.isSimulation) {
      conversation = demoUpsertConversation({
        clientId: client.id,
        channel: input.channel,
        externalUserId: input.externalUserId,
        customerName: input.customerName,
      });

      const isPauseActive =
        conversation.bot_paused &&
        (!conversation.bot_paused_until ||
          new Date(conversation.bot_paused_until).getTime() > Date.now());

      if (conversation.bot_paused && !isPauseActive) {
        demoUpdateConversation(conversation.id, {
          bot_paused: false,
          bot_paused_until: null,
        });
        conversation.bot_paused = false;
      }

      if (isPauseActive) {
        demoAppendMessages([
          {
            conversation_id: conversation.id,
            client_id: client.id,
            role: "user",
            content: input.userMessage,
            external_message_id: input.externalMessageId ?? null,
          },
        ]);
        demoUpdateConversation(conversation.id, {
          last_message_at: new Date().toISOString(),
        });
        return {
          replyText: null,
          handoffTriggered: false,
          whatsappFallbackUrl,
          conversationId: conversation.id,
          skipped: true,
          skipReason: "bot_paused",
        };
      }
    }

    const services = demoGetServices(client.id);
    const faqs = demoGetFaqs(client.id);
    const recentMessages: ConversationTurn[] = conversation
      ? demoGetMessagesByConversation(conversation.id)
          .slice(-10)
          .map((m) => ({
            role: m.role === "user" ? "user" : "assistant",
            content: m.content,
          }))
      : [];

    const systemPrompt = buildSystemPrompt({
      client,
      services,
      faqs,
      channel: input.channel,
    });

    const provider = getAIProvider(client.ai_provider, client.ai_model, client.ai_api_key);
    const aiResult = await provider.generateReply({
      systemPrompt,
      history: recentMessages,
      userMessage: input.userMessage,
    });

    if (!input.isSimulation && conversation) {
      demoAppendMessages([
        {
          conversation_id: conversation.id,
          client_id: client.id,
          role: "user",
          content: input.userMessage,
          external_message_id: input.externalMessageId ?? null,
          tokens_used: 0,
        },
        {
          conversation_id: conversation.id,
          client_id: client.id,
          role: "assistant",
          content: aiResult.replyText,
          external_message_id: null,
          tokens_used: aiResult.tokensUsed,
        },
      ]);

      demoUpdateConversation(conversation.id, {
        last_message_at: new Date().toISOString(),
        ...(aiResult.requestHumanHandoff && input.channel === "whatsapp"
          ? {
              bot_paused: true,
              bot_paused_until: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            }
          : {}),
      });

      demoIncrementClientUsage(client.id, 1);
    }

    return {
      replyText: aiResult.replyText,
      handoffTriggered: aiResult.requestHumanHandoff,
      whatsappFallbackUrl,
      conversationId: conversation?.id ?? null,
      providerUsed: aiResult.providerUsed,
      modelUsed: aiResult.modelUsed,
    };
  }

  // --- Supabase Production Path ---
  const supabase = getSupabaseAdmin();

  if (input.externalMessageId) {
    const { data: existingMsg } = await supabase
      .from("messages")
      .select("id, conversation_id")
      .eq("external_message_id", input.externalMessageId)
      .maybeSingle();

    if (existingMsg) {
      return {
        replyText: null,
        handoffTriggered: false,
        whatsappFallbackUrl: null,
        conversationId: (existingMsg as { conversation_id: string }).conversation_id,
        skipped: true,
        skipReason: "duplicate",
      };
    }
  }

  const { data: clientData, error: clientError } = await supabase
    .from("clients")
    .select("*")
    .eq("id", input.clientId)
    .maybeSingle();

  if (clientError || !clientData) {
    throw new Error(`Client not found for id=${input.clientId}`);
  }

  const client = clientData as unknown as Client;
  const whatsappFallbackUrl = buildWhatsAppLink(
    client.whatsapp_display_number,
    `Hi ${client.business_name}, I have a question: ${input.userMessage.slice(0, 200)}`
  );

  if (
    !input.isSimulation &&
    (!client.is_active || client.monthly_messages_used >= client.monthly_message_limit)
  ) {
    return {
      replyText: buildFallbackContactMessage(client),
      handoffTriggered: true,
      whatsappFallbackUrl,
      conversationId: null,
    };
  }

  let conversation: Conversation | null = null;
  if (!input.isSimulation) {
    const { data: existingConv } = await supabase
      .from("conversations")
      .select("*")
      .eq("client_id", client.id)
      .eq("channel", input.channel)
      .eq("external_user_id", input.externalUserId)
      .maybeSingle();

    if (existingConv) {
      conversation = existingConv as unknown as Conversation;
      if (input.customerName && !conversation.customer_name) {
        await supabase
          .from("conversations")
          .update({ customer_name: input.customerName } as never)
          .eq("id", conversation.id);
      }
    } else {
      const { data: newConv, error: convErr } = await supabase
        .from("conversations")
        .insert({
          client_id: client.id,
          channel: input.channel,
          external_user_id: input.externalUserId,
          customer_name: input.customerName || null,
          last_message_at: new Date().toISOString(),
        } as never)
        .select("*")
        .single();

      if (convErr || !newConv) {
        throw new Error(`Failed to create conversation: ${convErr?.message}`);
      }
      conversation = newConv as unknown as Conversation;
    }

    const isPauseActive =
      conversation.bot_paused &&
      (!conversation.bot_paused_until ||
        new Date(conversation.bot_paused_until).getTime() > Date.now());

    if (conversation.bot_paused && !isPauseActive) {
      await supabase
        .from("conversations")
        .update({ bot_paused: false, bot_paused_until: null } as never)
        .eq("id", conversation.id);
      conversation.bot_paused = false;
    }

    if (isPauseActive) {
      await supabase.from("messages").insert({
        conversation_id: conversation.id,
        client_id: client.id,
        role: "user",
        content: input.userMessage,
        external_message_id: input.externalMessageId || null,
      } as never);

      await supabase
        .from("conversations")
        .update({ last_message_at: new Date().toISOString() } as never)
        .eq("id", conversation.id);

      return {
        replyText: null,
        handoffTriggered: false,
        whatsappFallbackUrl,
        conversationId: conversation.id,
        skipped: true,
        skipReason: "bot_paused",
      };
    }
  }

  const [servicesRes, faqsRes, historyRes] = await Promise.all([
    supabase
      .from("services")
      .select("*")
      .eq("client_id", client.id)
      .order("sort_order", { ascending: true }),
    supabase.from("faqs").select("*").eq("client_id", client.id),
    conversation
      ? supabase
          .from("messages")
          .select("role, content, created_at")
          .eq("conversation_id", conversation.id)
          .order("created_at", { ascending: false })
          .limit(10)
      : Promise.resolve({ data: [] }),
  ]);

  const services = (servicesRes.data ?? []) as unknown as Service[];
  const faqs = (faqsRes.data ?? []) as unknown as Faq[];
  const recentMessages = ((historyRes.data ?? []) as unknown as Pick<Message, "role" | "content">[])
    .reverse()
    .map<ConversationTurn>((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.content,
    }));

  const systemPrompt = buildSystemPrompt({
    client,
    services,
    faqs,
    channel: input.channel,
  });

  const provider = getAIProvider(client.ai_provider, client.ai_model, client.ai_api_key);
  const aiResult = await provider.generateReply({
    systemPrompt,
    history: recentMessages,
    userMessage: input.userMessage,
  });

  if (!input.isSimulation && conversation) {
    const nowIso = new Date().toISOString();

    await supabase.from("messages").insert([
      {
        conversation_id: conversation.id,
        client_id: client.id,
        role: "user",
        content: input.userMessage,
        external_message_id: input.externalMessageId || null,
        tokens_used: 0,
      },
      {
        conversation_id: conversation.id,
        client_id: client.id,
        role: "assistant",
        content: aiResult.replyText,
        external_message_id: null,
        tokens_used: aiResult.tokensUsed,
      },
    ] as never);

    const convUpdate: Record<string, unknown> = {
      last_message_at: nowIso,
    };

    if (aiResult.requestHumanHandoff && input.channel === "whatsapp") {
      convUpdate.bot_paused = true;
      convUpdate.bot_paused_until = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    }

    await supabase
      .from("conversations")
      .update(convUpdate as never)
      .eq("id", conversation.id);

    await supabase.rpc("increment_client_messages_used", {
      p_client_id: client.id,
      p_amount: 1,
    } as never);
  }

  return {
    replyText: aiResult.replyText,
    handoffTriggered: aiResult.requestHumanHandoff,
    whatsappFallbackUrl,
    conversationId: conversation?.id ?? null,
    providerUsed: aiResult.providerUsed,
    modelUsed: aiResult.modelUsed,
  };
}
