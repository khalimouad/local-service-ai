-- Add per-client AI provider, model, and optional API key override columns
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS ai_provider TEXT NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS ai_model TEXT,
  ADD COLUMN IF NOT EXISTS ai_api_key TEXT;
