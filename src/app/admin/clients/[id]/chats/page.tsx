import { notFound } from "next/navigation";
import { getSupabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import {
  demoGetClientById,
  demoGetMessagesByClient,
  demoListConversations,
} from "@/lib/demoStore";
import { ChatLogsViewer } from "@/components/admin/ChatLogsViewer";
import type { Client, Conversation, Message } from "@/types/database";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminClientChatsPage({ params }: PageProps) {
  const { id } = await params;

  let client: Pick<Client, "id" | "business_name"> | null = null;
  let conversations: Conversation[] = [];
  let allMessages: Message[] = [];

  if (!isSupabaseAdminConfigured()) {
    const demoClient = demoGetClientById(id);
    if (!demoClient) notFound();
    client = { id: demoClient.id, business_name: demoClient.business_name };
    conversations = demoListConversations(id);
    allMessages = demoGetMessagesByClient(id);
  } else {
    const supabase = getSupabaseAdmin();

    const { data: clientData } = await supabase
      .from("clients")
      .select("id, business_name")
      .eq("id", id)
      .maybeSingle();

    if (!clientData) {
      notFound();
    }

    client = clientData as unknown as Pick<Client, "id" | "business_name">;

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

    conversations = (convsRes.data ?? []) as unknown as Conversation[];
    allMessages = (msgsRes.data ?? []) as unknown as Message[];
  }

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
