# Solana Briefing Agent — repo memory

Repo for the **CoinGecko API × Superteam "Long Tail"** Solana hackathon.
Build window: **1–15 Dec 2026** (submit by **15 Dec, 23:59 UTC**). Winners 22 Dec.
Tracks: Consumer Apps · AI Agents · Trading & Financial Markets · Analytics, Data & Media.

Project direction: **CoinDayTime**, a chat-first time-of-day analytics agent for Solana tokens.
Users ask window-comparison, cross-window, or strategy-backtest questions; the AI agent picks a
typed tool and the backend computes deterministic, cited results. The old Tail Brief wallet
briefing remains as a secondary surface. See `docs/IDEA.md` for the original brainstorm.

## Live surfaces
- Web: https://tail-brief-web.vercel.app/dashboard/chat
- API: https://tail-brief-api.vercel.app
- Analytics: `POST /analytics/windows/compare`, `/windows/cross`, `/strategies/test`; token resolve at `GET /search/resolve?symbol=`.

## Environment
- Node 24.x, npm 12, Python 3, `curl`, `jq` available.
- Key: `COINGECKO_API_KEY` (Pro/Analyst plan). Keep in `.env`, never commit; commit `.env.example`.
- Neon Postgres + Realtime is provisioned (`neon init` / `neon deploy`). `DATABASE_URL` is the switch: with it the backend uses Postgres; without it, the JSON stores are the fallback.
- AI: Vercel AI SDK v7 + `@openrouter/ai-sdk-provider`; default model `meta/muse-ember-1.1:free` (OpenRouter free Muse Ember 1.1). The AI SDK is ESM-only, so the narrative lives in the Next.js app on Vercel, not the CommonJS Express backend. The Express API/workers stay on Fly.
- Devnet RPC: the supplied Ankr key is suspended (HTTP 401). Use `https://api.devnet.solana.com` for local/demo, or a Helius/QuickNode devnet endpoint. Never commit a keyed RPC URL.
- App build plan: `docs/APP-PLAN.md` (stack, packages, brief pipeline, 24–36h block plan).
- Pro base URL: `https://pro-api.coingecko.com/api/v3` · header `x-cg-pro-api-key: <key>`
- Keyless fallback (verified working): `https://api.coingecko.com/api/v3` and
  `https://api.geckoterminal.com/api/v2` (same onchain paths minus `/onchain`).
- SDKs: `@coingecko/coingecko-typescript` (`new Coingecko({ proAPIKey, environment: "pro" })`),
  Python `coingecko-sdk` (`Coingecko(pro_api_key=..., environment="pro")`).

## Skills installed (repo `.agents/skills/`, tracked by `skills-lock.json`)
- `coindaytime` — local skill for the chat route, analytics engine, artifact cards, and Vercel deploy.
- `coingecko` — market-data rules, endpoint discovery, docs MCP usage.
- `solana-dev` — Solana Kit/Anchor/wallet/testing/keychain guidance.
- `use-usdc` — Circle USDC balances, SPL transfers, ATA handling, and 6-decimal safety.
- `neon*` — Postgres, Realtime, Auth, Functions, Object Storage, AI Gateway.
- Restore with `npx skills install`; add another with `npx skills add <owner/repo> -p -y --copy`.

## AI tooling
- Docs MCP: `https://docs.coingecko.com/mcp` — tool `search_coingecko_api` (no key needed).
- Data MCP: `https://mcp.pro-api.coingecko.com/mcp` — live market/onchain data (needs pro key).
- Docs index: `https://docs.coingecko.com/llms.txt` — add `.md` to any docs URL for markdown.
- Builder kit: `https://faint-thicket-5vqq.here.now/` — `KIT.md`, `start/`, `resources/`.
- Recipes (learn from, don't resubmit): `github.com/cg-growth/content/tree/main/hackathon-kits/long-tail-builder-kit`.

## CoinGecko endpoints that matter for Solana
| Need | Endpoint |
|---|---|
| Token price + 24h change by address | `/onchain/simple/networks/solana/token_price/{addresses}` |
| Token name/logo/GT score/mint+freeze authority/holders | `/onchain/networks/solana/tokens/{address}/info` |
| Token market data + top pools | `/onchain/networks/solana/tokens/{address}?include=top_pools` |
| Trending / new pools | `/onchain/networks/solana/trending_pools`, `/new_pools` |
| Screen pools (liquidity, volume, age, checks) | `/onchain/pools/megafilter?networks=solana` |
| Pool candles | `/onchain/networks/solana/pools/{pool}/ohlcv/{tf}` |
| Top holders / holder history | `/onchain/networks/solana/tokens/{address}/top_holders`, `/holders_chart` |
| Top traders (Beta, post-2023 tokens) | `/onchain/networks/solana/tokens/{address}/top_traders` |
| Wallet balances (top 50, priced) | `/onchain/wallets/{address}/balances?networks=solana` |
| Wallet PnL (realized+unrealized) | `/onchain/wallets/{address}/pnl?networks=solana` |
| Wallet trades / transfers | `/onchain/networks/solana/wallets/{address}/trades`, `/transfers` |
| Coin prices / markets / history | `/simple/price`, `/coins/markets`, `/coins/{id}/market_chart/range` |
| Coin search + Solana mint lookup | `/search?query=`, `/coins/{id}` (`platforms.solana`) |
| Trending / gainers-losers | `/search/trending`, `/coins/top_gainers_losers` |
| News / insights | `/news`, `/insights` |
| Tokenized stocks, ETFs, commodities | `/rwas/list`, `/rwas/{id}`, `/rwas/{id}/tickers`, `/rwas/issuers/list` |
| Category market caps | `/coins/categories` |

Solana notes: network id `solana`; wrapped SOL `So11111111111111111111111111111111111111112`;
native SOL address `11111111111111111111111111111111`; `no_honeypot` unsupported → use
`checks=good_gt_score` + mint/freeze authority + holder distribution.

## Pro extras (validated, Analyst key)
- `/key` → **500 req/min, 500,000 credits/month**. Use it to drive budgets/TTLs.
- `/coins/megafilter`, `/coins/top_gainers_losers?duration=24h&top_coins=all|300`,
  `/coins/list/new` → movers/new listings in one call.
- `/onchain/categories` → narrative heat.
- Safety depth: `.../tokens/{t}/holders_chart`, `.../pools/{p}/liquidity_events` (rug detection),
  `.../tokens/{t}/trades`, `/top_traders`.
- `/global/fear_and_greed_chart`, `/coins/{id}/history?date=DD-MM-YYYY`.
- WebSocket (Basic+): C1 price, G1 token price, G2 trades, G3 OHLCV, G4 new tokens (Analyst+),
  G5 pool stats; 100 subs/channel/socket.
- Enterprise-only (not ours): cross-network `token_price/multi`, `tokens/multi`, supply charts.

## Hackathon rules that shape the code
- CoinGecko API must be a **core** part of the product; other APIs OK.
- Must **use Solana**: onchain data, wallet connection, a transaction, a payment, or a program.
- Working build; README needs setup, `env.example`, "How CoinGecko API is used",
  "How Solana is used", and 2–4 screenshots.
- Attribute "Data by CoinGecko API" wherever data is shown; computed scores/labels are ours.
- Never commit the key; call the API from a server/proxy, not client code.

## Backend (`backend/`)
TypeScript/Node (Express) proxy + cache + per-user watchlist/alerts + FCM poller. The API key never leaves the server.
- Run: `cd backend && npm install && npm run dev` (or `npm run build && npm start`). Loads repo-root `.env`.
- Auth: `POST /users` → `apiKey` once; send `Authorization: Bearer <apiKey>` on user endpoints.
- Public: `GET /health`, `GET /endpoints` (full request/response catalog), `GET /search?q=bonk|symbol=BONK`
  (icons, 24h price, exact-symbol-first), `GET /token/:address/security`,
  `GET /token/:address/exit-quote?amount=|amountUsd=`, `GET /token/:address/ohlcv?timeframe=day|hour|minute&from=&to=`.
  `GET /` redirects to `/endpoints`.
- Per user: `GET /users/me`, `POST /users/rotate-key`, `GET/POST /watchlist` (`?enrich=none|price|security`),
  `POST /watchlist` also accepts `coinId` or `symbol` and resolves the Solana mint,
  `PATCH/DELETE /watchlist/:id`, `GET/POST /alerts`, `DELETE /alerts/:id`, `GET/POST /devices`, `DELETE /devices/:token`.
- Seamless: `POST /watchlist` accepts an `alerts` array (watch + alerts in one call); `POST /alerts` auto-resolves
  the latest device, auto-registers an unknown token, fills symbol/name from CoinGecko, and auto-adds to the watchlist.
- Multi-wallet: `POST/GET /wallets`, `GET/PATCH/DELETE /wallets/:id`, `POST /wallets/:id/refresh`,
  `GET /widget?deviceToken=`. First snapshot = balances + PnL + trades. The wallet worker detects a new large trade,
  a concentration crossing, or a newly entered token, and sends a per-user daily summary.
- Wallet env: `WALLET_REFRESH_INTERVAL_MS`, `WALLET_ACTIVITY_COOLDOWN_MS`, `WALLET_LARGE_TRADE_USD`,
  `WALLET_CONCENTRATION_PCT`, `DAILY_SUMMARY_HOUR_UTC`, `DAILY_SUMMARY_INTERVAL_MS`, `WIDGET_MAX_STALE_MS`.
- Alert types: `mint_authority_change`, `freeze_authority_change`, `holder_share_above`,
  `liquidity_below_usd`, `liquidity_drop_pct`, `price_above`, `price_below`.
- Cache: price 20s, token info 5m, pools 60s, holders 5m, wallet balances 30s, wallet PnL 5m, wallet trades 15s, markets 60s.
- History: `PostgresHistoryStore` (`src/store/postgresHistoryStore.ts`) persists OHLCV in the `history_series` table; `HistoryStore` (`data/history.json`) is the fallback when `DATABASE_URL` is empty. Only missing ranges are fetched, the open tail is refreshed with a 2-candle overlap. Policy: `docs/STORAGE-POLICY.md`.
- History env: `HISTORY_MAX_POINTS_PER_SERIES`, `HISTORY_OVERLAP_CANDLES`, `OHLCV_MAX_PAGES`.
- Store: `PostgresStore` (`src/store/postgresStore.ts`) is primary; `JsonStore` (`backend/data/db.json`) is the fallback. Users are keyed by SHA-256 API-key hash.
- Brief contracts: `packages/shared` (`@tail-brief/shared`) holds the Zod `Brief`, `Metric`, `Citation`, `BriefItem`, `Delivery`, `AiRun`, `UserInterestProfile`, `InterestTag`, `UserTokenInterest`, and AI narrative schemas. Build/typecheck/test with `npm --prefix packages/shared run build|typecheck|test`. The package is CommonJS so the backend can import it; the AI SDK stays in Next.js because it is ESM-only.
- Brief tables: `briefs` stores the canonical `payload` JSONB; `brief_items` and `citations` are normalized for querying; `deliveries` tracks web/Telegram/email/push sends; `ai_runs` tracks provider/model/tokens/cost/latency.
- Personalization tables: `user_profiles` (timezone/language/frequency/max items/risk), `interest_tags` (seeded taxonomy: asset class, ecosystem, sector, theme, RWA, token), `user_interests` (weighted tags), `user_token_interests` (specific tokens), `user_exclusions` (muted tags/tokens/topics). The collector must use these alongside wallet + watchlist; declared interests outrank inferred ones.
- Brief collector: `src/services/briefs/collector.ts` loads wallet snapshot (refreshing if stale), watchlist, declared tags/tokens, and exclusions; fetches token info/pools, batches `/coins/markets` by coin id, expands tags via category ids, ranks movers, and builds `wallet`, `movers`, `interests`, `rwa`, `safety`, `discovery` sections. The `rwa` section uses `/coins/markets?category=tokenized-stock` for cited tokenized-equity metrics. `src/services/briefs/draft.ts` owns stable metric/citation ids and rejects items without references. `BriefSchema.parse` is the final gate before `PostgresBriefStore`/`JsonBriefStore` persists `briefs.payload` + normalized `brief_items`/`citations`.
- Brief routes: `POST /briefs`, `GET /briefs?limit=&status=&kind=`, `GET /briefs/latest`, `GET /briefs/:id`, and `PATCH /briefs/:id/narrative`. All require the API key. `POST /briefs` stays deterministic and synchronous; the AI call lives in the Next.js BFF.
- Billing: `subscriptions` (plan/status/period), `credit_accounts` (balance + lifetime totals), `credit_ledger` (append-only deltas with idempotency), `payments` (USDC tx rows, not wired yet). `BillingStore` has `getStatus`, `getLedger`, `grantCredits`, `consumeCredits`; Postgres uses `SELECT ... FOR UPDATE` and JSON fallback uses `data/billing.json`. Entitlements live in `packages/shared/src/billing.ts`.
- Billing routes: `GET /billing/status`, `GET /billing/ledger`, `POST /billing/consume`, and admin-gated `POST /billing/grant` (`x-billing-admin-secret`, `BILLING_ADMIN_SECRET`). Pro grants default to `BILLING_PRO_CREDITS`/`BILLING_PRO_DAYS`.
- Billing tests: `backend/test/billing.test.cjs` (JSON store) and `backend/test/billing-api.test.cjs` (status/grant/consume/ledger). Shared tests cover billing schemas.
- Brief tests: `backend/test/briefs.test.cjs` uses fake wallet/watchlist/CG deps to prove every displayed metric resolves to a citation and exclusions are honored; it also covers the narrative PATCH route and JSON-store narrative/AI-run persistence. Run `cd backend && npm test` (builds shared + backend first).
- Narrative route: `web/src/app/api/briefs/[id]/narrate/route.ts` loads the brief from `NEXT_PUBLIC_API_URL`, calls OpenRouter (`meta/muse-ember-1.1:free`, `reasoning.effort=low`), validates no digits and every `metricId`, then persists through `PATCH /briefs/:id/narrative`. The brief page exposes `Narrate with AI` / `Re-narrate`; the deterministic summary remains the fallback. Env on Vercel web: `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`.
- Web UI: `web/` is a Next.js 16 app based on the Panelo Pro dashboard template. Routes: `/dashboard/default` (overview), `/dashboard/search`, `/dashboard/watchlist`, `/dashboard/briefs`, `/dashboard/alerts`, `/dashboard/settings`. `web/src/lib/tailbrief.ts` is the browser API client (localStorage API key); `_components/tail-brief/*` holds the search/watchlist/brief panels. Every data view shows the CoinGecko attribution line.
- Web env: `BACKEND_URL`, `TAIL_BRIEF_API_KEY` (server-only demo fallback; browser may send `x-api-key` or Bearer), `OPENROUTER_API_KEY` (or `OPENROUTER`), `OPENROUTER_MODEL`, `OPENROUTER_BASE_URL`, `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME`.
- Cross-package Zod: shared schemas and backend import separate `zod` copies, so the Express error handler treats any error with `name === 'ZodError'` and an `issues` array as a validation error. Keep this guard when adding shared-schema parsing.
- Realtime: `GET /realtime/wallet-snapshots` returns a short-lived sealed Neon Realtime capability scoped to the authenticated user. `wallet_snapshots` is the replicated table; the client subscribes over the Realtime SDK. The DB URL and Realtime secret stay server-side.
- Deployed backend: `https://tail-brief-api.vercel.app` (Vercel project `uuzors-projects/tail-brief-api`, Postgres/Neon, CoinGecko key configured, push dry-run). Earlier Fly URL: `https://tail-brief-api.fly.dev`.
- Deployed frontend: `https://tail-brief-web.vercel.app` (Vercel project `uuzors-projects/tail-brief-web`, root directory `web`, `NEXT_PUBLIC_API_URL=https://tail-brief-api.vercel.app`).
- Poller: `POLL_INTERVAL_MS` (30s), `ALERT_COOLDOWN_MS` (15m); FCM v1 via service account, else dry-run.
- Env: see `.env.example` (`PORT`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NEON_REALTIME_URL`, `NEON_REALTIME_SECRET`, `FCM_SERVICE_ACCOUNT_JSON`, `FCM_PROJECT_ID`, …).

## Verify quickly
```bash
curl -s http://localhost:8080/health | jq '{store,realtime,counts,history}'
curl -s "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true" | jq .
curl -s "https://api.geckoterminal.com/api/v2/simple/networks/solana/token_price/So11111111111111111111111111111111111111112" | jq .
```

## Agent runtime and proposals
- Shared contract: `packages/shared/src/agent.ts` defines `AgentRunSchema`, `AgentUISchema`, `ProposalSchema`, `AlertProposalPayloadSchema`, `WatchlistProposalPayloadSchema`, and `StartAgentRunSchema`.
- Durable runtime: `backend/src/services/agent/runtime.ts` runs an OpenRouter tool loop (`resolve_token`, `compare_windows`, `cross_window`, `run_strategy`, `get_latest_brief`, `propose_watchlist_add`, `propose_alert`). It persists prose, a typed UI spec, steps, citations, token usage, and proposals through `AnalyticsStore.saveAgentRun`.
- Routes: `POST /agent/runs`, `GET /agent/runs?limit=`, `GET /agent/runs/:id`. The catalog documents them in `backend/src/docs/apiCatalog.ts`.
- Proposals never mutate state. `web/src/app/(main)/dashboard/chat/_components/proposal-card.tsx` and `web/src/lib/agent.ts` replay the existing alerts, briefs, or watchlist endpoints only after the user clicks Approve.
- The alert poller calls `recordMonitorRun` (`backend/src/services/agent/monitor.ts`) before FCM, so every triggered alert appears in `/dashboard/agent` with a brief proposal.
- Web inspector: `/dashboard/agent` (`page.tsx` + `_components/agent-ui.tsx`) renders artifact/proposal/text/trace nodes. Chat runs render inline and are not persisted; the inspector is for API and monitor runs.
- Env: backend needs `OPENROUTER_API_KEY` (or `OPENROUTER`), optional `OPENROUTER_BASE_URL`, `OPENROUTER_CHAT_MODEL`/`OPENROUTER_MODEL`, `AGENT_MAX_STEPS` (default 6).
- Tests: `backend/test/agent.test.cjs` covers tool loop/proposal shape; `packages/shared/test/agent.test.cjs` covers proposal validation and agent-run parsing.
- Alert create now auto-registers a `web-<userId>` device when the user has none, so a proposal approval works from the web demo.
- Vercel deploy pitfall: `vercel --prod` from the repo root uses the checked-in `.vercel/project.json`. To deploy the web project, set `VERCEL_ORG_ID=team_WbPZOz5524gQN53wY3xlHbay` and `VERCEL_PROJECT_ID=prj_ebG8l5aqCNRH53Wqkw7CggmEbyVc` explicitly; otherwise the API project may receive the build. Unset them before deploying the API.
