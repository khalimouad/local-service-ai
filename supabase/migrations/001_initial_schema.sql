-- =============================================================================
-- 001_initial_schema.sql
-- Multi-Tenant Local Service Website & Dual-Channel AI Quote Chatbot
-- =============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. clients
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  custom_domain TEXT UNIQUE,
  business_name TEXT NOT NULL,
  tagline TEXT,
  industry TEXT,
  description TEXT,
  logo_url TEXT,
  hero_image_url TEXT,
  primary_color TEXT NOT NULL DEFAULT '#2563EB',
  phone_number TEXT,
  whatsapp_display_number TEXT,
  whatsapp_phone_number_id TEXT UNIQUE,
  whatsapp_access_token TEXT,
  address TEXT,
  google_maps_embed_url TEXT,
  business_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  default_language TEXT NOT NULL DEFAULT 'en',
  ai_tone TEXT NOT NULL DEFAULT 'friendly, concise, professional',
  custom_system_instructions TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  monthly_message_limit INTEGER NOT NULL DEFAULT 1500 CHECK (monthly_message_limit >= 0),
  monthly_messages_used INTEGER NOT NULL DEFAULT 0 CHECK (monthly_messages_used >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clients_slug ON public.clients (slug);
CREATE INDEX IF NOT EXISTS idx_clients_custom_domain ON public.clients (custom_domain) WHERE custom_domain IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_clients_whatsapp_phone_number_id ON public.clients (whatsapp_phone_number_id) WHERE whatsapp_phone_number_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_clients_is_active ON public.clients (is_active);

-- -----------------------------------------------------------------------------
-- 2. services
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT,
  description TEXT,
  price_type TEXT NOT NULL DEFAULT 'fixed' CHECK (price_type IN ('fixed', 'starting_at', 'range', 'custom_quote')),
  price_min NUMERIC(10, 2),
  price_max NUMERIC(10, 2),
  currency TEXT NOT NULL DEFAULT 'USD',
  turnaround_time TEXT,
  warranty_info TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_services_client_id ON public.services (client_id, sort_order);

-- -----------------------------------------------------------------------------
-- 3. faqs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.faqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_faqs_client_id ON public.faqs (client_id);

-- -----------------------------------------------------------------------------
-- 4. reviews
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  review_date TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reviews_client_id ON public.reviews (client_id);

-- -----------------------------------------------------------------------------
-- 5. conversations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('web', 'whatsapp')),
  external_user_id TEXT NOT NULL,
  customer_name TEXT,
  bot_paused BOOLEAN NOT NULL DEFAULT false,
  bot_paused_until TIMESTAMPTZ,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (client_id, channel, external_user_id)
);

CREATE INDEX IF NOT EXISTS idx_conversations_client_last_msg ON public.conversations (client_id, last_message_at DESC);

-- -----------------------------------------------------------------------------
-- 6. messages
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'human_agent')),
  content TEXT NOT NULL,
  external_message_id TEXT UNIQUE,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON public.messages (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_client_id ON public.messages (client_id);
CREATE INDEX IF NOT EXISTS idx_messages_external_id ON public.messages (external_message_id) WHERE external_message_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 7. Triggers & Helper Functions
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_clients_updated_at ON public.clients;
CREATE TRIGGER trg_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Atomic monthly message counter increment
CREATE OR REPLACE FUNCTION public.increment_client_messages_used(p_client_id UUID, p_amount INTEGER DEFAULT 1)
RETURNS INTEGER AS $$
DECLARE
  v_new_count INTEGER;
BEGIN
  UPDATE public.clients
  SET monthly_messages_used = monthly_messages_used + p_amount
  WHERE id = p_client_id
  RETURNING monthly_messages_used INTO v_new_count;
  RETURN v_new_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Public-safe view of active clients (excludes sensitive WhatsApp credentials & internal AI config)
CREATE OR REPLACE VIEW public.public_clients AS
SELECT
  id,
  slug,
  custom_domain,
  business_name,
  tagline,
  industry,
  description,
  logo_url,
  hero_image_url,
  primary_color,
  phone_number,
  whatsapp_display_number,
  address,
  google_maps_embed_url,
  business_hours,
  default_language,
  is_active
FROM public.clients
WHERE is_active = true;

GRANT SELECT ON public.public_clients TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 8. Row-Level Security (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Clients: Do NOT expose raw clients table to anon (use public_clients view or service role).
-- Authenticated admin users have full CRUD access.
CREATE POLICY "Authenticated admins have full access to clients"
  ON public.clients
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Services: Public read for active clients; full CRUD for authenticated admins.
CREATE POLICY "Public can read services of active clients"
  ON public.services
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.clients c
      WHERE c.id = services.client_id AND c.is_active = true
    )
  );

CREATE POLICY "Authenticated admins have full access to services"
  ON public.services
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- FAQs: Public read for active clients; full CRUD for authenticated admins.
CREATE POLICY "Public can read faqs of active clients"
  ON public.faqs
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.clients c
      WHERE c.id = faqs.client_id AND c.is_active = true
    )
  );

CREATE POLICY "Authenticated admins have full access to faqs"
  ON public.faqs
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Reviews: Public read for active clients; full CRUD for authenticated admins.
CREATE POLICY "Public can read reviews of active clients"
  ON public.reviews
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.clients c
      WHERE c.id = reviews.client_id AND c.is_active = true
    )
  );

CREATE POLICY "Authenticated admins have full access to reviews"
  ON public.reviews
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Conversations & Messages: Restricted to authenticated admins (and service_role bypasses RLS).
CREATE POLICY "Authenticated admins have full access to conversations"
  ON public.conversations
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated admins have full access to messages"
  ON public.messages
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
