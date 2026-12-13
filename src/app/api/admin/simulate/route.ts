import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { processIncomingMessage } from "@/lib/ai/chatEngine";

const simulateSchema = z.object({
  clientId: z.string().uuid(),
  channel: z.enum(["web", "whatsapp"]),
  message: z.string().trim().min(1).max(1500),
});

export async function POST(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = simulateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const result = await processIncomingMessage({
      clientId: parsed.data.clientId,
      channel: parsed.data.channel,
      externalUserId: `admin-sim-${user.id}`,
      userMessage: parsed.data.message,
      isSimulation: true,
    });

    return NextResponse.json({
      replyText: result.replyText,
      handoffTriggered: result.handoffTriggered,
    });
  } catch (error) {
    console.error("[POST /api/admin/simulate] Error:", error);
    return NextResponse.json(
      { error: "Simulation failed. Check GEMINI_API_KEY and Supabase configuration." },
      { status: 500 }
    );
  }
}
