# LocalService AI — Multi-Tenant Service Website & Dual-Channel AI Quote Platform

A production-ready multi-tenant SaaS/agency platform for local service businesses (electronics repair, auto mechanics, appliance repair, home services). Onboard a new client in minutes and give them:

1. **Mobile-first service website** at `/s/[slug]` (plus custom domain mapping via Next.js middleware) — strictly for services (no carts or e-commerce).
2. **Unified AI Quote & Support Engine** (`src/lib/ai/chatEngine.ts`) backed by a single master Gemini API key and live Supabase pricing/FAQ tables.
3. **Dual-Channel Chat**:
   - **Web Chat Widget** (`src/components/ChatWidget.tsx` + `POST /api/chat` with IP rate limiting).
   - **Meta WhatsApp Cloud API Webhook** (`GET` & `POST /api/webhooks/whatsapp` with HMAC-SHA256 signature verification and Graph API v21.0 replies).
4. **Centralized Admin Dashboard** (`/admin`) protected by Supabase Auth, with full Client/Service/FAQ/Review CRUD, live Web & WhatsApp bot simulator, monthly quota bars, and Human Takeover inbox.

---

## Architecture Overview

```text
├── supabase/
│   ├── migrations/001_initial_schema.sql   # Tables, indexes, RLS, public_clients view, atomic quota RPC
│   └── seed.sql                            # Sample client: FixPro Electronics Repair (8 services, 5 FAQs, 4 reviews)
├── src/
│   ├── app/
│   │   ├── s/[slug]/page.tsx               # Multi-tenant storefront + dynamic SEO & LocalBusiness JSON-LD
│   │   ├── api/chat/route.ts               # Web widget endpoint (Zod + Upstash/in-memory rate limit)
│   │   ├── api/webhooks/whatsapp/route.ts  # Meta WhatsApp Cloud API verification & message webhook
│   │   ├── api/admin/simulate/route.ts     # Admin-only live bot test simulator
│   │   └── admin/                          # Protected Agency Dashboard, Client Editor, Chat Logs Inbox
│   ├── components/
│   │   ├── StorefrontView.tsx              # Mobile-first client storefront UI
│   │   ├── ChatWidget.tsx                  # Floating web chat widget with localStorage session & WhatsApp handoff
│   │   └── admin/                          # NewClientModal, ClientEditor (4 tabs), ChatLogsViewer
│   ├── lib/
│   │   ├── ai/provider.ts                  # Swappable AIProvider interface + Gemini 2.5 implementation
│   │   ├── ai/chatEngine.ts                # Channel-agnostic processIncomingMessage() brain
│   │   ├── whatsapp/cloudApi.ts            # Meta x-hub-signature-256 verification + Graph API v21.0 sender
│   │   ├── rateLimit.ts                    # Upstash Redis rate limiter with in-memory local fallback
│   │   └── supabase/                       # Browser, Server, and Service-Role clients
│   └── middleware.ts                       # Admin auth guard + custom domain -> /s/[slug] rewrites
```

---

## 1. Local Setup & Supabase Database

### Prerequisites
- Node.js 20+
- A [Supabase](https://supabase.com) project
- A [Google AI Studio](https://aistudio.google.com) Gemini API key

### Step-by-Step

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Fill in your Supabase keys and `GEMINI_API_KEY` (keep `GEMINI_API_KEY` server-side only — never prefix with `NEXT_PUBLIC_`).

3. **Run the SQL migration & seed data in Supabase:**
   - Open your Supabase Dashboard → **SQL Editor**.
   - Paste and run `supabase/migrations/001_initial_schema.sql`.
   - Paste and run `supabase/seed.sql` to create the demo shop **FixPro Electronics Repair** (`/s/fixpro-electronics`).

4. **Create an Admin user in Supabase Auth:**
   - Go to **Authentication → Users → Add User** (Email/Password).
   - Use those credentials to sign in at `/admin/login`.

5. **Run locally:**
   ```bash
   npm run dev
   ```
   - Demo storefront: `http://localhost:3000/s/fixpro-electronics`
   - Admin dashboard: `http://localhost:3000/admin`

---

## 2. Deploying to Vercel

1. Push this repository to GitHub and import it in [Vercel](https://vercel.com).
2. Add all environment variables from `.env.example` in **Project Settings → Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
   - `META_APP_SECRET`
   - `WHATSAPP_DEFAULT_ACCESS_TOKEN`
   - `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` *(recommended for production rate limiting)*
   - `NEXT_PUBLIC_APP_URL` *(e.g. `https://app.youragency.com`)*
3. **Optional Custom Domains per Client:**
   - Add the client's custom domain (e.g. `fixproaustin.com`) under **Vercel Project → Settings → Domains**.
   - Enter the exact domain in the client's **Admin Dashboard → General & Branding → Custom Domain** field.
   - `src/middleware.ts` automatically rewrites requests on that domain to `/s/[slug]`.

---

## 3. Connecting a Client's WhatsApp Business Number (Meta Developers)

1. Go to [developers.facebook.com](https://developers.facebook.com) and create a **Business** app with the **WhatsApp** product enabled.
2. **Configure the Webhook (one-time agency setup):**
   - Navigate to **WhatsApp → Configuration → Webhook → Edit**.
   - **Callback URL:** `https://your-vercel-domain.com/api/webhooks/whatsapp`
   - **Verify Token:** Must match your `WHATSAPP_WEBHOOK_VERIFY_TOKEN` env var.
   - Click **Verify and Save**, then subscribe to the **`messages`** webhook field.
3. **Copy your App Secret:**
   - Go to **App Settings → Basic → App Secret** and save it as `META_APP_SECRET` in Vercel. Every incoming webhook is verified via `x-hub-signature-256`.
4. **Create a Permanent System User Access Token:**
   - In Meta Business Suite → **System Users**, create an Admin system user, assign the WhatsApp Business Account, and generate a permanent token with `whatsapp_business_messaging` and `whatsapp_business_management`.
   - Set this as `WHATSAPP_DEFAULT_ACCESS_TOKEN` (or store per-client tokens in the Admin Dashboard).
5. **Map a Client's Phone Number:**
   - In **WhatsApp → API Setup**, copy the client's **Phone Number ID**.
   - Open your **Admin Dashboard → Client → AI & WhatsApp** tab, paste the **WhatsApp Phone Number ID**, and save.
   - Send a WhatsApp message to that number — the webhook routes it to the matching client, runs the shared AI pricing engine, logs the conversation in **Chat Logs**, and replies automatically!
