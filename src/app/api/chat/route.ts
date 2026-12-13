import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { checkChatRateLimit } from "@/lib/rateLimit";
import { processIncomingMessage } from "@/lib/ai/chatEngine";

const chatRequestSchema = z.object({
  slug: z.string().min(1).max(120),
  sessionId: z.string().min(4).max(128),
  message: z.string().trim().min(1, "Message cannot be empty").max(1500),
});

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug");
    const sessionId = searchParams.get("sessionId");

    if (!slug || !sessionId) {
      return NextResponse.json({ messages: [] });
    }

    const supabase = getSupabaseAdmin();
    const { data: client } = await supabase
      .from("clients")
      .select("id")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (!client) {
      return NextResponse.json({ messages: [] });
    }

    const clientId = (client as { id: string }).id;
    const { data: conversation } = await supabase
      .from("conversations")
      .select("id")
      .eq("client_id", clientId)
      .eq("channel", "web")
      .eq("external_user_id", sessionId)
      .maybeSingle();

    if (!conversation) {
      return NextResponse.json({ messages: [] });
    }

    const { data: messages } = await supabase
      .from("messages")
      .select("id, role, content, created_at")
      .eq("conversation_id", (conversation as { id: string }).id)
      .order("created_at", { ascending: true })
      .limit(50);

    return NextResponse.json({ messages: messages ?? [] });
  } catch (error) {
    console.error("[GET /api/chat] Error:", error);
    return NextResponse.json({ messages: [] }, { status: 200 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rate = await checkChatRateLimit(`web:${ip}`);

    if (!rate.success) {
      return NextResponse.json(
        {
          error: "Too many messages sent. Please wait a minute before trying again.",
        },
        {
          status: 429,
          headers: {
            "X-RateLimit-Remaining": String(rate.remaining),
            "X-RateLimit-Reset": String(rate.reset),
          },
        }
      );
    }

    const body = await request.json();
    const parsed = chatRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid chat request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { slug, sessionId, message } = parsed.data;
    const supabase = getSupabaseAdmin();

    const { data: client, error: clientError } = await supabase
      .from("clients")
      .select("id, is_active")
      .eq("slug", slug)
      .maybeSingle();

    if (clientError || !client) {
      return NextResponse.json({ error: "Business not found." }, { status: 404 });
    }

    const result = await processIncomingMessage({
      clientId: (client as { id: string }).id,
      channel: "web",
      externalUserId: sessionId,
      userMessage: message,
    });

    return NextResponse.json({
      replyText:
        result.replyText ??
        "A team member has stepped into this chat and will reply shortly.",
      handoffTriggered: result.handoffTriggered,
      whatsappFallbackUrl: result.whatsappFallbackUrl,
    });
  } catch (error) {
    console.error("[POST /api/chat] Error:", error);
    return NextResponse.json(
      { error: "Unable to process your message right now. Please try again or call us directly." },
      { status: 500 }
    );
  }
}
