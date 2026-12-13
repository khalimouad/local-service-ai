export type PriceType = "fixed" | "starting_at" | "range" | "custom_quote";
export type ChatChannel = "web" | "whatsapp";
export type MessageRole = "user" | "assistant" | "human_agent";

export interface BusinessHours {
  [key: string]: string;
}

export interface Client {
  id: string;
  slug: string;
  custom_domain: string | null;
  business_name: string;
  tagline: string | null;
  industry: string | null;
  description: string | null;
  logo_url: string | null;
  hero_image_url: string | null;
  primary_color: string;
  phone_number: string | null;
  whatsapp_display_number: string | null;
  whatsapp_phone_number_id: string | null;
  whatsapp_access_token: string | null;
  address: string | null;
  google_maps_embed_url: string | null;
  business_hours: BusinessHours;
  default_language: string;
  ai_provider?: string | null;
  ai_model?: string | null;
  ai_api_key?: string | null;
  ai_tone: string;
  custom_system_instructions: string | null;
  is_active: boolean;
  monthly_message_limit: number;
  monthly_messages_used: number;
  created_at: string;
  updated_at: string;
}

export type PublicClient = Omit<
  Client,
  | "whatsapp_phone_number_id"
  | "whatsapp_access_token"
  | "ai_tone"
  | "custom_system_instructions"
  | "monthly_message_limit"
  | "monthly_messages_used"
  | "created_at"
  | "updated_at"
>;

export interface Service {
  id: string;
  client_id: string;
  name: string;
  category: string | null;
  description: string | null;
  price_type: PriceType;
  price_min: number | null;
  price_max: number | null;
  currency: string;
  turnaround_time: string | null;
  warranty_info: string | null;
  is_featured: boolean;
  sort_order: number;
  created_at?: string;
}

export interface Faq {
  id: string;
  client_id: string;
  question: string;
  answer: string;
  created_at?: string;
}

export interface Review {
  id: string;
  client_id: string;
  author_name: string;
  rating: number;
  comment: string | null;
  review_date: string | null;
  created_at?: string;
}

export interface Conversation {
  id: string;
  client_id: string;
  channel: ChatChannel;
  external_user_id: string;
  customer_name: string | null;
  bot_paused: boolean;
  bot_paused_until: string | null;
  last_message_at: string;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  client_id: string;
  role: MessageRole;
  content: string;
  external_message_id: string | null;
  tokens_used: number;
  created_at: string;
}

export interface ClientStorefrontData {
  client: PublicClient;
  services: Service[];
  faqs: Faq[];
  reviews: Review[];
}
