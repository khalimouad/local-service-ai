import { notFound } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { ChatLogsViewer } from "@/components/admin/ChatLogsViewer";
import type { Client, Conversation, Message } from "@/types/database";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminClientChatsPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = getSupabaseAdmin();

  const { data: clientData } = await supabase
    .from("clients")
    .select("id, business_name")
    .eq("id", id)
    .maybeSingle();

  if (!clientData) {
    notFound();
  }

  const client = clientData as unknown as Pick<Client, "id" | "business_name">;

  const [convsRes, msgsRes] = await Promise.all([
    supabase
      .from("conversations")
      .select("*")
      .eq("client_id", id)
      .order("last_message_at", { ascending: false })
      .limit(100),
    supabase
      .from("messages")
      .select("*")
      .eq("client_id", id)
      .order("created_at", { ascending: true })
      .limit(1000),
  ]);

  const conversations = (convsRes.data ?? []) as unknown as Conversation[];
  const allMessages = (msgsRes.data ?? []) as unknown as Message[];

  const messagesByConversation = allMessages.reduce<Record<string, Message[]>>((acc, msg) => {
    if (!acc[msg.conversation_id]) acc[msg.conversation_id] = [];
    acc[msg.conversation_id].push(msg);
    return acc;
  }, {});

  return (
    <ChatLogsViewer
      clientId={client.id}
      businessName={client.business_name}
      initialConversations={conversations}
      messagesByConversation={messagesByConversation}
    />
  );
}
