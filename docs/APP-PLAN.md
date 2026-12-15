# Tail Brief — real app build plan

Status: proposed · 2026-12-14
Product source of truth: `docs/IDEA.md`, `docs/DATA-AND-DELIVERY.md`,
`docs/DELIVERY-FORMAT.md`, `docs/COMPETITORS.md`.

This plan turns the product docs into a buildable application. The existing backend is the
data/proxy/worker layer; the missing app is the brief engine plus web, Telegram, email, auth,
and USDC billing.

## 1. Decision summary

| Area | Choice | Why |
|---|---|---|
| Web app | **Next.js 16 (App Router) + React + TypeScript on Vercel** | Best fit for AI SDK streaming, server components, SEO/share pages, and fast UI delivery. |
| UI | **Tailwind CSS + shadcn/ui + Radix + lucide-react** | Fast, accessible, easy to make look like a real product instead of a demo. |
| AI SDK | **Vercel AI SDK v7 in Next.js** + **`@openrouter/ai-sdk-provider`** | AI SDK v7 and the OpenRouter provider are ESM-only; Next.js runs them natively. Express stays CommonJS. |
| AI model | **`meta/muse-ember-1.1:free`** via OpenRouter | Free tier, 1M context, good enough for short `why` lines; deterministic fallback when rate-limited. |
| AI boundary | **Next.js server route owns narrative; Express owns metrics** | Avoids converting the whole Express backend to ESM just to import the AI SDK. |
| API | Keep the existing **Express/TypeScript backend** and add brief/auth/billing routes | Reuses the verified CoinGecko proxy, Postgres stores, Realtime, workers, and key isolation. |
| Database | **Neon Postgres**; existing raw SQL stays, **Drizzle ORM** for new app tables | Avoid a risky rewrite of working stores; get typed queries for the new domain. |
| Realtime | **Neon Realtime** (already wired) | Live wallet snapshots without polling. |
| Jobs | **node-cron for the hackathon**, **pg-boss** after | No Redis; Postgres-backed queue when durability matters. |
| Telegram | **grammY** + `@grammyjs/parse-mode` — deferred until web delivery works | Bot token is available; web is the first delivery channel. |
| Email | **Resend** + **React Email** | Fastest path to a designed daily digest. |
| Chart images | **satori** + **@resvg/resvg-js** | Render the 7-day sparkline as PNG for Telegram/email. |
| Auth | **Sign In With Solana (SIWS)** + HttpOnly JWT session | Wallet-native, no password database, no third-party auth dependency. |
| Payments | **Solana Pay USDC**, prepaid 30-day credits | Real Solana transaction, simple subscription model, no recurring-program complexity. |
| Deploy | Web on **Vercel**; API/workers on **Fly.io**; DB on **Neon** | Vercel is ideal for Next.js; Fly keeps the long-running pollers and Postgres pool off serverless. |
| Testing | **Vitest + React Testing Library + Playwright + MSW** | Unit, component, and end-to-end coverage without a heavy test stack. |
| Observability | **Sentry + PostHog**; Langfuse optional for LLM traces | Catch runtime errors, measure funnel/retention, inspect prompts. |

**Recommendation: do not use LangChain, Prisma, Firebase Auth, or a native mobile app for the
hackathon.** They add moving parts without helping the core demo. Use a responsive PWA first;
Expo/React Native can come later.

## 2. What exists vs what is missing

### Already in the repo
- CoinGecko Pro proxy with in-process TTL cache and key isolation (`backend/src/coingecko`).
- Wallet balances, PnL, trades, snapshots, watchlists, alerts, devices (`backend/src/services`).
- Postgres stores and history store (`backend/src/store`).
- Neon Realtime facade and `/realtime/wallet-snapshots`.
- Alert poller and wallet worker (`backend/src/worker`).
- FCM dry-run/real push support.
- API catalog at `/endpoints`.
- Product, data, delivery, and competitive docs.

### Missing for the real app
- Canonical `Brief` schema and brief persistence.
- RWA, news/insights, movers, macro, and safety ingest services.
- Deterministic metric builder and citation graph.
- AI narrative layer with citation/format validation.
- Web app: landing, wallet connect, onboarding, dashboard, brief page, share page, settings.
- Wallet-native auth/session.
- Telegram bot and email templates/delivery.
- USDC billing and entitlement checks.
- Share links, delivery history, analytics, tests, CI.

## 3. Architecture

```
Wallet / Telegram / Email
        │
        ▼
┌─────────────────────────────┐
│ Next.js web (Vercel)        │  UI, SIWS, share pages, BFF proxy
│  - server components        │  AI narrative via AI SDK → OpenRouter
│  - /api/backend/* proxy     │
└─────────────┬───────────────┘
              │ HTTPS + HttpOnly session
              ▼
┌─────────────────────────────┐
│ Express API + workers (Fly) │
│  - brief metrics pipeline   │
│  - auth / billing           │
│  - Telegram webhook         │
│  - cron + wallet worker     │
└──────┬──────────────┬───────┘
       │              │
       ▼              ▼
  CoinGecko Pro   Neon Postgres
  (server only)   + Neon Realtime
```

Rules:
1. The browser never receives the CoinGecko key, the Neon URL, or the Realtime secret.
2. The API is never called while rendering a page. Ingest writes the store; briefs read the store.
3. One canonical `Brief` JSON feeds web, Telegram, and email.
4. Every displayed number has a citation `{endpoint, params, fetched_at, source_url}`.
5. A cold or stale render degrades to “as of …”, never to an error.

### Vercel deployment

- `web/` is a Next.js 16 app deployed on **Vercel**.
- The Express API + workers stay on **Fly.io** because the pollers are long-running and the
  Postgres pool does not fit Vercel’s serverless model.
- Next.js proxies API calls through `web/src/app/api/backend/[...path]/route.ts` to `BACKEND_URL`
  so browser cookies stay same-origin.
- Vercel server env: `BACKEND_URL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`,
  `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME`, `NEXT_PUBLIC_APP_URL`,
  `NEXT_PUBLIC_SOLANA_RPC_URL`, `NEXT_PUBLIC_USDC_MINT`, `NEXT_PUBLIC_USDC_RECIPIENT`.
- Never put `COINGECKO_API_KEY`, `DATABASE_URL`, `NEON_REALTIME_SECRET`, or
  `OPENROUTER_API_KEY` in a `NEXT_PUBLIC_*` variable. `COINGECKO_API_KEY`, `DATABASE_URL`, and
  `NEON_REALTIME_SECRET` stay on Fly; `OPENROUTER_API_KEY` stays server-side on Vercel.
- If Vercel Deployment Protection blocks preview testing, generate a Protection Bypass secret and
  use `x-vercel-protection-bypass` for agent/curl checks.

### Solana devnet RPC

The supplied Ankr devnet URL was tested and is **not usable**: HTTP 401, “API key disabled …
suspended for a breach of the Ankr Terms of Use (Freemium fair use)” (reference
`FB-20261209-F09`). Do not build against it.

Verified fallback:

```text
https://api.devnet.solana.com
getHealth → {"result":"ok"}
getVersion → solana-core 4.5.0
latency ~185 ms
```

Use `SOLANA_RPC_URL` in `.env` (never commit a keyed RPC URL). For production/devnet reliability,
use a Helius or QuickNode devnet endpoint; the public endpoint is fine for local development and
the hackathon demo.

## 4. AI SDK decision

### Why the AI layer lives in Next.js, not Express

`ai@7` and `@openrouter/ai-sdk-provider@3` are **ESM-only** (`"type": "module"`). The Express
backend is CommonJS (`module: commonjs`), and TypeScript compiles dynamic `import()` to `require()`,
which cannot load ESM-only packages. Do **not** add AI packages to `backend/`.

The AI layer is a Next.js server route: `POST /api/briefs/[id]/narrate`. It loads the metric-only
Brief from Express, calls OpenRouter, validates the prose, and posts the result back to Express.

### Use Vercel AI SDK v7 + OpenRouter in `web/`

Packages:

```bash
# web workspace
npm i ai @openrouter/ai-sdk-provider zod@^3.25.76

# optional fallback providers
npm i @ai-sdk/openai @ai-sdk/anthropic @ai-sdk/google

# chat UI
npm i @ai-sdk/react
```

Keep **one Zod major** across backend, web, and `packages/shared`. The backend currently resolves
`zod@3.25.76`; the OpenRouter provider supports `^3.25.76 || ^4.1.8`. If you upgrade to Zod 4,
upgrade every workspace at once.

Why this SDK:
- **Structured output** with Zod: `generateObject` is exactly the right primitive for “write one
  `why` line per metric”.
- **Provider-agnostic**: OpenRouter is the first provider; swapping to OpenAI/Anthropic is one
  env change if the free model is rate-limited.
- **Streaming + tools**: future “ask your brief” chat can call backend tools without a rewrite.
- **Next.js-native**: `@ai-sdk/react` gives `useChat`; server routes stream naturally.
- **No LangChain tax**: no chains, agents, or memory abstractions we do not need.

### Model strategy
- Daily brief: **`meta/muse-ember-1.1:free`** via OpenRouter. It is free, has a 1M context, and is
  more than enough for short `why` lines. (The user said “muse amber 1”; the OpenRouter catalog
  lists it as **Muse Ember 1.1 (free)**.)
- Chat / deep explanation: same model first; move to a paid model only if quality or rate limits
  demand it.
- Env: `OPENROUTER_API_KEY`, `OPENROUTER_MODEL=meta/muse-ember-1.1:free`,
  `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME`, optional `AI_CHAT_MODEL`.
- Free-tier reality: expect 429s and queueing. Use `p-retry`/backoff, cap briefs per minute, and
  always fall back to deterministic templates. The brief must never be blocked by the LLM.
- Keep `AI_PROVIDER` as a switch (`openrouter` default, `openai`/`anthropic` optional).

### The “no hallucinated numbers” contract
The model receives a JSON array of metrics and returns only:

```ts
const narrativeSchema = z.object({
  summary: z.string().max(240),
  items: z.array(z.object({
    metricId: z.string(),
    why: z.string().max(120),
  })).max(8),
});
```

Validation after generation:
1. Every `metricId` exists in the input metrics.
2. No `why` contains a digit. Numbers are rendered by React/Telegram/email from the metric, not
   from the model.
3. No `why` exceeds the channel limit.
4. No unsupported claim markers (e.g. “because”, “due to”) unless the metric includes a news ref.
5. On failure: retry once with a stricter prompt, then fall back to templates such as
   `"after the latest headline"` / `"top-10 holders are concentrated"`.

Store every attempt in `ai_runs` with model, prompt version, tokens, latency, cost, and status.

## 5. Package manifest

### Web (`web/`)

```bash
# app
next react react-dom typescript

# styling / UI
tailwindcss @tailwindcss/postcss
class-variance-authority clsx tailwind-merge lucide-react next-themes sonner
# shadcn/ui adds the Radix primitives you select:
# @radix-ui/react-popover @radix-ui/react-dialog @radix-ui/react-tabs
# @radix-ui/react-tooltip @radix-ui/react-dropdown-menu @radix-ui/react-switch
# @radix-ui/react-slider @radix-ui/react-scroll-area @radix-ui/react-separator

# data / forms
@tanstack/react-query @tanstack/react-table
react-hook-form @hookform/resolvers zod
date-fns nuqs

# charts / content
recharts lightweight-charts
react-markdown remark-gfm rehype-sanitize

# AI narrative + chat (AI SDK v7 is ESM-only; keep it in Next.js)
ai @openrouter/ai-sdk-provider @ai-sdk/react zod

# realtime
@neon/realtime

# Solana wallet + SIWS + payments
@solana/wallet-adapter-base @solana/wallet-adapter-react
@solana/wallet-adapter-react-ui @solana/wallet-adapter-wallets
@solana/web3.js @solana/pay @solana/spl-token
bs58 tweetnacl siws
qrcode.react

# session (if web owns the cookie)
jose cookie

# observability
@sentry/nextjs posthog-js
```

### Backend (`backend/`)

```bash
# AI: intentionally NOT in the backend.
# `ai` and `@openrouter/ai-sdk-provider` are ESM-only; the AI narrative lives in Next.js.

# new DB tables / typed queries
drizzle-orm drizzle-kit
# pg is already installed

# delivery
grammy @grammyjs/parse-mode @grammyjs/auto-retry
resend @react-email/components @react-email/render
satori @resvg/resvg-js

# jobs / rate limiting
node-cron          # hackathon
pg-boss            # post-hackathon durable queue
p-limit p-retry bottleneck

# payments / auth
@solana/pay @solana/spl-token @solana/web3.js bs58 bignumber.js
# jsonwebtoken is already installed

# observability
@sentry/node posthog-node

# ids
nanoid
```

### Shared (`packages/shared/`)

```bash
zod typescript
```

### Testing / tooling (root)

```bash
pnpm turbo typescript eslint prettier husky lint-staged
vitest @vitest/coverage-v8
@testing-library/react @testing-library/jest-dom jsdom msw
@playwright/test @axe-core/playwright
@faker-js/faker
# optional LLM regression: promptfoo or evalite
```

### Infra / accounts
- Neon Postgres + Realtime (already provisioned).
- Fly.io for API/workers (already configured).
- Vercel for web.
- Telegram bot via BotFather.
- Resend account + verified sending domain.
- Solana RPC: Helius/QuickNode devnet; public `api.devnet.solana.com` is the verified fallback.
- USDC recipient wallet + `USDC_MINT` (devnet/mainnet).
- Sentry + PostHog projects.

## 6. Data model additions

Keep existing tables. Add:

| Table | Purpose |
|---|---|
| `briefs` | One row per generated brief: user, wallet, kind, status, `as_of`, payload JSONB, summary, model, prompt version, share slug, visibility. |
| `brief_items` | Ranked items per section: `wallet`, `movers`, `interests`, `rwa`, `safety`, `news`, `macro`, `discovery`; metric ids, `why`, materiality, citation ids; interest tags/weight in `metadata`. |
| `citations` | `{endpoint, params, fetched_at, source_url, response_hash}`; optional raw JSON for audit. |
| `deliveries` | Channel, status, sent_at, error, external id (Telegram message id / Resend id). |
| `user_profiles` | Timezone, language, brief frequency, max items, risk appetite. |
| `interest_tags` | Taxonomy: asset class, ecosystem, sector, theme, RWA underlying/issuer, token. Seeded with memecoins, stocks, ETFs, Solana, tech, e-commerce, etc. |
| `user_interests` | Declared/inferred tag interests with weight and source. |
| `user_token_interests` | Specific token interests by network + address (CoinGecko id/symbol optional). |
| `user_exclusions` | Muted tags, tokens, or topics. |
| `telegram_links` | Chat id ↔ user id, username, muted_until. |
| `email_preferences` | Email, frequency, muted_until, unsubscribe token. |
| `subscriptions` | Plan, status, credits remaining, period end. |
| `payments` | USDC tx signature, reference, amount, status, paid_at, raw JSON. |
| `ai_runs` | Provider, model, prompt version, tokens, cost, latency, validation status. |
| `rwa_underlyings` | Underlying assets (NVDA, TSLA, …). |
| `rwa_issuers` | xStocks, Ondo, etc. |
| `rwa_tokens` | Solana-listed RWA tokens + platform addresses. |
| `rwa_tickers` | Venue prices, spread, liquidity, freshness. |
| `news_items` | Headlines + `related_coin_ids`, posted_at, source. |
| `insights` | Per-coin insights + related ids. |
| `safety_snapshots` | GT score, mint/freeze authority, top-10, flags, holder trend. |
| `movers_cache` | Top gainers/losers, megafilter, category heat. |
| `macro_snapshots` | Fear & greed, SOL/stablecoin context. |

Indexes: `briefs(user_id, created_at desc)`, unique `briefs(share_slug)`, `citations(brief_id)`,
`deliveries(status, created_at)`, `user_interests(user_id)`, `user_token_interests(user_id)`,
`rwa_tokens(address)`, `news_items(posted_at desc)`.

## 7. Brief pipeline

```
trigger → collect → normalize metrics → rank → narrate → validate → render → deliver → track
```

### 7.1 Trigger
- Daily cron at the user’s local 08:00 (store timezone; default UTC).
- On-demand `POST /briefs`.
- Alert-triggered briefs from the existing poller/wallet worker (`kind=alert`).
- Weekly recap (`kind=weekly`) later.

### 7.2 Collect
- Wallet snapshot: balances, PnL, trades (refresh if stale).
- Watchlist: token info + prices.
- RWA exposure: match held/watchlist mints to `rwa_tokens`; fetch `/rwas/{id}/tickers` for tracked
  underlyings; compute cross-issuer/cross-venue spread.
- News/insights: `/news`, `/insights?coin_id=…`; filter by `related_coin_ids`.
- Movers: `/coins/top_gainers_losers`, `/coins/megafilter`, `/onchain/categories`.
- Safety: `/tokens/{t}/info`, `/top_holders`, `/holders_chart`, `/liquidity_events`,
  `/top_traders`.
- Macro: `/global/fear_and_greed_chart?days=7`.
- Price move since headline: `/coins/{id}/market_chart/range` or token OHLCV.

All calls go through the existing `CoinGeckoClient` (cache, retry, budget). Ingest writes the
store; the render path reads only the store.

### 7.2a Build the personalization universe
A brief is per user. Wallet holdings are only one input; users also declare what they want to
follow:

- **Asset class:** memecoins, tokenized stocks, ETFs, stablecoins, L1, DeFi.
- **Ecosystem:** Solana, Ethereum, Base, etc.
- **Sector/theme:** tech, e-commerce, AI, energy, healthcare, finance, RWA, long tail.
- **Specific tokens:** CoinGecko coin id or network + contract address.
- **RWA underlyings:** NVDA, TSLA, SPY, QQQ, etc.
- **Exclusions:** muted tags, tokens, or topics.

The collector loads `user_profiles`, `user_interests` (joined to `interest_tags`),
`user_token_interests`, and `user_exclusions`, then builds:

```ts
type InterestContext = {
  tagIds: string[];
  tokenAddresses: string[];
  weights: Map<string, number>;
  exclusions: Set<string>;
  preferences: UserPreferences;
};
```

Expansion:
- `ecosystem:solana` → Solana network / Solana category.
- `asset_class:memecoin` → meme-token category / megafilter.
- `sector:tech` / `sector:ecommerce` → curated CoinGecko category ids.
- `rwa_underlying:nvda` → `/rwas/nvidia/tickers`.
- `user_token_interests` → direct token info, price, safety, news.

If the user has declared nothing, infer from wallet + watchlist and fall back to broad market
context. Declared interests always outrank inferred ones.

MVP collector scope (implemented): wallet snapshot + watchlist + specific tokens + declared
tags expanded through `/coins/markets` categories + safety + discovery. News, RWA ticker
spreads, top-gainers/losers, and macro fear/greed remain follow-ups.

### 7.3 Normalize into metrics
```ts
type Metric = {
  id: string;
  kind: 'price' | 'change' | 'value' | 'spread' | 'safety' | 'flow' | 'macro';
  label: string;
  value: number | string | boolean;
  unit?: 'usd' | 'pct' | 'bps' | 'count';
  citationId: string;
  asOf: string;
};
```

Every metric carries one citation. The `Brief` object stores `metrics` + `citations`; renderers
look up by id.

### 7.4 Rank
Materiality score combines:
- absolute 24h change × wallet share,
- **interest weight** from declared tags/tokens (declared > inferred > default),
- safety severity (mint/freeze authority, top-10 concentration, liquidity pull),
- RWA spread / issuer mismatch,
- news relevance and move-since-headline,
- new token / new listing,
- dust filter (ignore < 0.5% of wallet unless it is a safety event).

Output: `wallet` (what changed), `interests` (declared themes/tokens), `rwa`, `safety`, `news`,
`macro`, and one `discovery` item outside the user’s interests for serendipity. Cap each interest
tag to 2 items so one theme cannot dominate.

### 7.5 Narrate (Next.js AI route)
- Express returns the Brief with deterministic fallback `why` lines.
- Next.js `POST /api/briefs/[id]/narrate` loads metrics from Express, calls OpenRouter via the AI
  SDK, validates, and posts the result to `PATCH /briefs/:id/narrative`.
- If OpenRouter returns 429 or fails validation, keep the deterministic fallback.
- Persist `ai_runs` through the backend so cost/quality are auditable.

### 7.6 Render
- Web: React components; citation superscripts + popovers.
- Telegram: MarkdownV2, 5–8 lines, one photo, two buttons.
- Email: React Email HTML; same sections.
- Share: public read-only page at `/share/[slug]`.

### 7.7 Deliver + track
- Telegram `sendPhoto` / `sendMessage`.
- Resend email.
- Web share link.
- Existing FCM for push alerts.
- Write `deliveries`; emit PostHog events; Sentry on failures.

## 8. API surface to add

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/siws/nonce` | Create a single-use SIWS nonce + message. |
| POST | `/auth/siws/verify` | Verify signature; set HttpOnly session cookie. |
| POST | `/auth/logout` | Clear session. |
| GET | `/auth/me` | Session user + entitlements. |
| GET | `/interests/taxonomy` | Interest tags: asset classes, ecosystems, sectors, themes, RWA underlyings. |
| GET | `/users/me/interests` | User preferences, declared tags, specific tokens, exclusions. |
| PUT | `/users/me/interests` | Replace preferences/interests/tokens/exclusions. |
| POST | `/briefs` | Generate a brief (`kind=daily\|on_demand\|alert`). |
| GET | `/briefs` | User’s brief history. |
| GET | `/briefs/latest` | Latest ready brief. |
| GET | `/briefs/:id` | Full brief + citations. |
| PATCH | `/briefs/:id/narrative` | Persist validated AI summary/why lines + `ai_runs` metadata. |
| POST | `/briefs/:id/share` | Create/rotate public share slug. |
| GET | `/public/briefs/:slug` | Read-only public brief. |
| GET | `/rwa/underlyings` | RWA universe. |
| GET | `/rwa/:id/tickers` | Issuer/venue prices + spread. |
| GET | `/movers` | Cached movers/narratives. |
| GET | `/news?coinIds=…` | Cached news/insights. |
| POST | `/billing/quote` | Create USDC payment request. |
| POST | `/billing/verify` | Verify tx; add credits. |
| GET | `/billing/status` | Plan, credits, period end, entitlements. |
| GET | `/billing/ledger` | Credit grant/consume history. |
| POST | `/billing/consume` | Idempotently spend credits (AI narrative). |
| POST | `/billing/grant` | Admin/demo grant + Pro activation; disabled unless configured. |
| POST | `/telegram/link` | Create one-time link token for the bot. |
| POST | `/telegram/webhook` | grammY webhook. |
| POST | `/email/subscribe` | Add/update email preferences. |
| GET | `/email/unsubscribe` | One-click unsubscribe. |
| POST | `/chat` | Streaming “ask your brief” (optional). |

All request/response schemas live in `packages/shared` and are reused by web and backend.

The Next.js BFF adds `POST /api/briefs/[id]/narrate` (AI SDK + OpenRouter). It is not an Express
route because the AI SDK is ESM-only. It calls backend `GET /briefs/:id` and
`PATCH /briefs/:id/narrative`.

## 9. Web app plan

### Pages
- `/` — landing with a live sample brief and “Connect wallet”.
- `/connect` — wallet adapter + SIWS.
- `/onboarding` — add wallets, choose interests (asset class, ecosystem, sector, specific tokens,
  RWA), channels, timezone.
- `/dashboard` — portfolio, latest brief, what changed, alerts, delivery status.
- `/briefs/[id]` — canonical brief: Your wallet, Your interests, RWA, Safety, News, Discovery,
  citations.
- `/share/[slug]` — public read-only brief.
- `/rwa` — issuer/venue comparison table.
- `/alerts` — rules, history, mute.
- `/billing` — free/pro, USDC QR, credits.
- `/settings` — wallets, channels, API key, export/delete.
- `/chat` — ask-your-brief (optional phase).

### Components
- `BriefHeader`, `BriefSection`, `MetricRow`, `CitationPopover`, `Sparkline`, `SafetyChip`,
  `RwaSpreadTable`, `InterestPicker`, `TokenInterestSearch`, `ExclusionList`,
  `WalletConnectButton`, `SiwsGate`, `UsdcPayCard`, `ChannelCard`, `MuteButton`, `ShareButton`.
- Server components for the brief page; client components only for wallet, charts, forms.

### Design language
- Neutral dark/light theme; one accent for direction; green/red only as a secondary signal.
- Tabular numbers; `$12,480`, `−3.1%`; always show `as of HH:MM UTC`.
- Progressive disclosure: summary visible, citations/tables expand.
- Mobile-first; PWA manifest and share target later.

### State/data
- TanStack Query for client cache; server components for initial data.
- React Hook Form + Zod for onboarding/settings.
- `nuqs` for URL state (filters, date ranges).
- `sonner` for toasts.
- Optimistic updates for mute/watchlist.

## 10. Telegram and email

### Telegram (primary)
- `grammY` webhook mounted at `POST /telegram/webhook`; secret token header.
- `/start <linkToken>` links chat to user.
- Daily brief: one `sendPhoto` with a 7-day sparkline PNG; caption ≤1024 chars; buttons
  `Full brief` and `Mute 24h`.
- Alert messages: one line + citation link; cooldown + per-user cap.
- `@grammyjs/parse-mode` for MarkdownV2 escaping; no tables.
- Store `update_id` for idempotency.

### Email
- Resend + React Email.
- Subject front-loaded, preheader, hero, 3–5 sections, one CTA, footer with as-of + attribution.
- Daily or weekly; triggered alerts.
- Unsubscribe token + preferences page.
- Host chart PNG on R2/S3 or Vercel Blob; email clients do not render SVG reliably.

## 11. Auth and payments

### SIWS flow
1. `POST /auth/siws/nonce` → nonce, domain, statement, issuedAt, expiration.
2. Wallet signs the SIWS message.
3. `POST /auth/siws/verify` → verify signature, nonce single-use, domain, expiry.
4. Set HttpOnly `SameSite=Lax` JWT cookie (7 days) + refresh; `GET /auth/me`.
5. Keep API-key auth for programmatic access.

Use `siws` + `tweetnacl` + `bs58` on the backend. Never trust a wallet address sent without a
signature.

### USDC billing
- Free: one wallet, delayed daily brief.
- Pro: ~$12/month, paid in USDC on Solana; prepaid 30-day credits.
- Flow:
  1. `POST /billing/quote` → `{reference, recipient, amount, memo, expiresAt}`.
  2. Web shows Solana Pay QR / `solana:` URL.
  3. User pays.
  4. `POST /billing/verify` with tx signature.
  5. Backend verifies mint, recipient, amount, reference, and expiry; marks payment; adds credits.
  6. Idempotency by tx signature; replay protection; confirmation polling.
- Use `@solana/pay` + `@solana/spl-token`; store the reference keypair server-side.
- No auto-renew for the hackathon. Add a renewal reminder + one-click payment later.

## 12. Build plan

### Hackathon MVP (must ship)
1. **Contracts + schema** — `packages/shared` Brief/Citation schemas; `briefs`, `brief_items`,
   `citations`, `deliveries` tables.
2. **Deterministic brief endpoint** — `POST /briefs` builds metrics from existing wallet snapshot +
   watchlist + declared interests + token safety + movers; returns `Brief` with citations. No AI yet.
   Implemented in `backend/src/services/briefs/collector.ts` with `POST/GET /briefs`.
3. **AI narrative** — Next.js AI route using Vercel AI SDK `generateObject`; validation + fallback; `ai_runs`.
4. **Web brief page** — Next.js page with sections, citation popovers, share slug.
5. **Wallet auth + onboarding** — SIWS, add wallet, choose channels.
6. **Telegram** — link chat, send daily brief with sparkline + buttons.
7. **Pro credits + USDC payment** — credit ledger + entitlements implemented; USDC quote/verify remains blocked on recipient/mint.
8. **Demo polish** — landing page, sample brief, README sections, screenshots/video.

### Post-hackathon (should ship)
- Email digest + preferences.
- “Ask your brief” streaming chat with tools.
- Weekly recap and alert-triggered briefs.
- RWA issuer/venue comparison page with cross-issuer spread.
- pg-boss durable jobs, retries, dead-letter queue.
- Per-endpoint credit budget + circuit breaker.
- Share analytics, referral loop, public newsletter.
- Native Expo app or PWA share target.
- SOC2-ish audit trail: raw responses, prompt versions, delivery logs.

### Suggested order for the next 24–36 hours
| Block | Work | Output |
|---|---|---|
| 0–2h | Shared schemas + interest taxonomy + DB migration | Types + tables |
| 2–6h | Brief collector + personalization universe + metric builder | `POST /briefs` deterministic |
| 6–9h | AI narrative in Next.js route | Cited `why` lines |
| 9–13h | Next.js brief page + share | Demoable web brief |
| 13–16h | SIWS + interest onboarding | Real wallet session |
| 16–19h | Telegram bot (only after web is green) | Daily brief in chat |
| 19–21h | USDC quote/verify | Paid Pro flow |
| 21–24h | Polish, README, screenshots, demo | Submission |

Email and chat are explicitly **post-hackathon** unless the core is done early.

**Web delivery is the priority.** Do not start the Telegram block until the web brief page and the
SIWS flow are working. The bot token is ready, but web is the first channel.

## 13. Acceptance criteria

- `POST /briefs` returns a `Brief` where every numeric display has a citation id.
- The brief reflects wallet + watchlist + declared interests, honors exclusions, and includes
  `wallet`, `interests`, and `discovery` sections where relevant.
- The LLM output contains no digits and every `metricId` resolves.
- Web brief renders on mobile; citations open; share link works without auth.
- SIWS session works; unauthenticated users cannot read another user’s brief.
- Telegram sends one photo + caption + two buttons; MarkdownV2 does not break on symbols.
- USDC verification rejects wrong mint/amount/recipient/reference and accepts a valid tx once.
- `npm run typecheck`, `npm run build`, and the test suite pass.
- README has setup, env, “How CoinGecko API is used”, “How Solana is used”, and screenshots.

## 14. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Deadline is tight | Ship the vertical slice above; email/chat are post-hackathon. |
| LLM hallucinates | Numbers come from code; model returns only `why`; validate no digits. |
| CoinGecko credits/rate limits | Cache-first, batch calls, `/key` budget check, circuit breaker. |
| Telegram MarkdownV2 escaping | Use `@grammyjs/parse-mode`; test symbols like `-`, `.`, `(`, `)`. |
| USDC verification bugs | Verify mint, recipient, amount, reference, expiry; idempotency by signature. |
| Public share leaks wallet data | Default to label/aggregate; require explicit opt-in to show address. |
| Two-service CORS/cookies | Proxy backend through Next.js `/api/backend/*`; same-origin cookies. |
| Model/provider outage | Fallback templates; provider-swappable via AI SDK. |
| AI SDK ESM vs CommonJS backend | Keep AI in the Next.js route; never import `ai` from Express. |
| Neon cold starts | Pool connections; keep API on Fly near the DB region. |

## 15. Decisions and open questions

### Resolved
- **AI:** OpenRouter `meta/muse-ember-1.1:free` via `@openrouter/ai-sdk-provider` (AI SDK v7).
- **Web:** Vercel (Next.js 16); API/workers stay on Fly.
- **Delivery:** web first; Telegram token is available but deferred until web works.
- **Devnet RPC:** the supplied Ankr key is suspended; public `api.devnet.solana.com` is verified.
  Use Helius/QuickNode for a more reliable devnet endpoint.

### Open
1. USDC recipient wallet and mint (devnet vs mainnet).
2. Resend API key / verified sending domain.
3. Vercel project/team and whether previews use Deployment Protection.
4. Production Solana RPC provider (Helius/QuickNode vs public devnet).
5. Do we need email for the demo, or web + Telegram only?

## 16. First five PRs

1. `feat(shared): Brief/Citation/Metric + interest-profile schemas; DB migration for briefs, citations, deliveries, and user interests`.
2. `feat(api): deterministic brief collector and POST /briefs, using wallet + watchlist + declared interests`.
3. `feat(web/ai): OpenRouter Muse Ember narrative route with validation, fallback, and ai_runs`.
4. `feat(web): Next.js brief page with citations, share slug, and sample data`.
5. `feat(auth): SIWS nonce/verify + session; wire wallet connect and interest onboarding`.

After those, add Telegram, USDC billing, and email in that order.
