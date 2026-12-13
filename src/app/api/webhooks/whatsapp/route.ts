import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import {
  demoAppendMessages,
  demoFindMessageByExternalId,
  demoGetClientByWhatsAppPhoneId,
  demoUpdateConversation,
  demoUpsertConversation,
} from "@/lib/demoStore";
import { processIncomingMessage } from "@/lib/ai/chatEngine";
import { sendWhatsAppTextMessage, verifyMetaSignature } from "@/lib/whatsapp/cloudApi";
import type { Client } from "@/types/database";

interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        messaging_product?: string;
        metadata?: {
          display_phone_number?: string;
          phone_number_id?: string;
        };
        contacts?: Array<{
          profile?: { name?: string };
          wa_id?: string;
        }>;
        messages?: Array<{
          from: string;
          id: string;
          timestamp?: string;
          type: string;
          text?: { body?: string };
        }>;
        statuses?: Array<unknown>;
      };
    }>;
  }>;
}

const NON_TEXT_REPLY =
  "Thanks for sending that! Our technician will review it and reply shortly.";

/**
 * GET /api/webhooks/whatsapp
 * Meta Webhook Verification Handshake
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const expectedToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

  if (mode === "subscribe" && token && expectedToken && token === expectedToken) {
    return new NextResponse(challenge ?? "", {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

/**
 * POST /api/webhooks/whatsapp
 * Incoming WhatsApp Cloud API messages
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  // 1. Validate Meta HMAC-SHA256 signature
  if (!verifyMetaSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Malformed JSON payload" }, { status: 400 });
  }

  // Always return 200 quickly to Meta even if downstream handling encounters an issue
  try {
    const entries = payload.entry ?? [];
    const supabase = getSupabaseAdmin();

    for (const entry of entries) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        if (!value) continue;

        // 2. Ignore delivery/read status updates
        if (!value.messages || value.messages.length === 0) {
          continue;
        }

        const phoneNumberId = value.metadata?.phone_number_id;
        if (!phoneNumberId) continue;

        // 4. Route to client by whatsapp_phone_number_id
        const { data: clientData } = await supabase
          .from("clients")
          .select("*")
          .eq("whatsapp_phone_number_id", phoneNumberId)
          .maybeSingle();

        if (!clientData) {
          console.warn(
            `[WhatsApp Webhook] No client mapped to phone_number_id=${phoneNumberId}`
          );
          continue;
        }

        const client = clientData as unknown as Client;
        const accessToken =
          client.whatsapp_access_token || process.env.WHATSAPP_DEFAULT_ACCESS_TOKEN;
        const customerName = value.contacts?.[0]?.profile?.name;

        for (const msg of value.messages) {
          const from = msg.from;
          const externalMessageId = msg.id;

          // 3. Handle Non-Text Messages (image, audio, video, document, location, sticker, etc.)
          if (msg.type !== "text" || !msg.text?.body?.trim()) {
            // Deduplicate first
            const { data: existing } = await supabase
              .from("messages")
              .select("id")
              .eq("external_message_id", externalMessageId)
              .maybeSingle();

            if (existing) continue;

            // Find or create conversation and pause bot for technician review
            const { data: existingConv } = await supabase
              .from("conversations")
              .select("id")
              .eq("client_id", client.id)
              .eq("channel", "whatsapp")
              .eq("external_user_id", from)
              .maybeSingle();

            let conversationId = (existingConv as { id: string } | null)?.id;
            const pauseUntil = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

            if (!conversationId) {
              const { data: newConv } = await supabase
                .from("conversations")
                .insert({
                  client_id: client.id,
                  channel: "whatsapp",
                  external_user_id: from,
                  customer_name: customerName || null,
                  bot_paused: true,
                  bot_paused_until: pauseUntil,
                  last_message_at: new Date().toISOString(),
                } as never)
                .select("id")
                .single();
              conversationId = (newConv as { id: string } | null)?.id;
            } else {
              await supabase
                .from("conversations")
                .update({
                  bot_paused: true,
                  bot_paused_until: pauseUntil,
                  last_message_at: new Date().toISOString(),
                } as never)
                .eq("id", conversationId);
            }

            if (conversationId) {
              await supabase.from("messages").insert([
                {
                  conversation_id: conversationId,
                  client_id: client.id,
                  role: "user",
                  content: `[Customer sent a ${msg.type} attachment]`,
                  external_message_id: externalMessageId,
                },
                {
                  conversation_id: conversationId,
                  client_id: client.id,
                  role: "assistant",
                  content: NON_TEXT_REPLY,
                },
              ] as never);
            }

            if (accessToken) {
              await sendWhatsAppTextMessage({
                phoneNumberId,
                accessToken,
                to: from,
                body: NON_TEXT_REPLY,
              });
            }
            continue;
          }

          // 5. Generate AI reply via shared chatEngine
          const result = await processIncomingMessage({
            clientId: client.id,
            channel: "whatsapp",
            externalUserId: from,
            userMessage: msg.text.body,
            externalMessageId,
            customerName,
          });

          // 6. Send reply via Meta Graph API (unless skipped due to dedupe or bot_paused)
          if (result.replyText && accessToken) {
            await sendWhatsAppTextMessage({
              phoneNumberId,
              accessToken,
              to: from,
              body: result.replyText,
            });
          } else if (result.replyText && !accessToken) {
            console.error(
              `[WhatsApp Webhook] Missing access token for client=${client.slug}`
            );
          }
        }
      }
    }
  } catch (error) {
    console.error("[WhatsApp Webhook] Unhandled processing error:", error);
  }

  // 7. Always return HTTP 200 to Meta
  return NextResponse.json({ status: "ok" }, { status: 200 });
}
