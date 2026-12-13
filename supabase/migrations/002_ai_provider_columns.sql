-- Add per-client AI provider and model selection columns
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS ai_provider TEXT NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS ai_model TEXT;
