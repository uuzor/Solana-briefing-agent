# CoinDayTime

Time-of-day analytics for Solana tokens, asked in chat.

**Live demo:** https://tail-brief-web.vercel.app · **API catalog:** https://tail-brief-api.vercel.app/endpoints

Built for the **CoinGecko × Superteam “Long Tail” hackathon**, AI Agents track.

![CoinDayTime window comparison](docs/screenshots/coindaytime-comparison.png)

![CoinDayTime strategy backtest](docs/screenshots/coindaytime-strategy.png)

## The problem

Crypto dashboards answer “what is the price now?”. They do not answer “is 04:00–09:00
actually stronger than 18:00–21:00 for this token?”, “when the morning session is down 2%,
what does the evening session do?”, or “what would a 3x long at 16:00 have returned?”.

Those questions need hourly candles, per-day bucketing in a timezone, a confidence interval,
a baseline, and a backtest with fees. A chat model cannot compute that reliably from memory.

CoinDayTime gives the model tools and keeps the math deterministic. The user asks in plain
language. The agent resolves the Solana mint, calls the analytics API, and returns a card with
charts, a confidence range, a data-quality badge, and a link to the CoinGecko call that produced
the data.

## What you can ask

- “Compare JUP 04:00–09:00 vs 18:00–21:00 over the last 90 days.”
- “When BONK is down 2% in 04:00–09:00, what does 18:00–21:00 do?”
- “3x long 1h every 16:00 on JUP when 16:00 price < 09:00 price with $1000.”
- “Show my latest cited brief.”

The agent can save an analysis or a strategy rule after the user asks. It can also propose a
price alert, a fresh cited brief, or a watchlist add. A proposal never mutates state: the user
sees the exact request body and approves it in the card.

## Why this is not a recipe reskin

| Recipe pattern | CoinDayTime |
|---|---|
| One token, one price question | Time windows, conditional rules, and strategy backtests |
| Model writes the answer | Model picks the tool; backend computes every number |
| Single number | Confidence interval, baseline, and data-quality badge |
| No audit trail | Every card links the exact CoinGecko OHLCV call |
| Stateless answer | Results are cached and can be saved as analyses or strategies |

## How CoinGecko API is used

The backend is the only process that holds the CoinGecko key. The web app and browser never see it.

| Capability | CoinGecko endpoint | Used for |
|---|---|---|
| Solana token OHLCV | `/onchain/networks/solana/tokens/{address}/ohlcv/{timeframe}` | Hourly candles for window comparison, cross-window, and backtests |
| Token search | `/search?query=` | Ticker/name lookup in the dashboard |
| Solana mint lookup | `/coins/{id}` → `platforms.solana` | Resolve a CoinGecko id to a Solana mint |
| Token market snapshot | `/coins/markets` | Search results with price, 24h move, and market-cap rank |
| Wallet context | `/onchain/wallets/{address}/balances?networks=solana` | Existing cited brief card available in chat |

All displayed market data is attributed **“Data by CoinGecko API.”**

## How Solana is used

- Every analysis is keyed to a **Solana mint**, not only a CoinGecko id. The resolver maps a
  ticker to `platforms.solana` and falls back to wrapped SOL for native SOL.
- The candles come from CoinGecko’s **Solana onchain** OHLCV endpoint, so the analytics run on
  the actual Solana token market.
- The app reuses the existing Solana wallet brief surface for users who ask for their latest
  wallet summary.
- The credit ledger is designed for **USDC top-ups on Solana**. The demo uses an admin grant
  path; on-chain USDC verification is not wired yet and the UI does not claim otherwise.

## Trust model: the model never invents a number

1. The agent calls a typed tool: `compareWindows`, `crossWindow`, `runStrategy`, or `resolveToken`.
2. The backend validates the request with shared Zod schemas.
3. The analytics service loads CoinGecko OHLCV, buckets candles by local day, and computes the
   result.
4. The result carries a citation, a confidence interval, a baseline, and a data-quality object.
5. The card renders every number. The model writes connective prose only.
6. The agent can propose a mutation, but only as a typed proposal with a result id and citation
   ids. Approval replays the existing endpoint, so the model never gets a write tool.

The backend also caches results by a canonical request hash and an engine version, so repeat
questions are fast and reproducible. Incomplete days are excluded and counted in the card.

## Architecture

```text
Next.js chat UI  ──x-api-key──▶  /api/chat (AI SDK v7 + OpenRouter)
                                      │
                                      ▼
                              Express analytics API  ──x-cg-pro-api-key──▶  CoinGecko Pro API
                                      │
                                      ├── Postgres or JSON stores
                                      ├── analytics cache, saved analyses, saved strategies
                                      ├── /agent/runs: autonomous tool loop, proposals, run log
                                      └── alert worker: monitor run + proposal on every trigger

The chat route is the low-latency path. The Express agent runtime is the durable path: the same
typed tools, an OpenAI-compatible OpenRouter tool loop, a persisted work log, and a typed UI
spec. The `/dashboard/agent` page renders that spec through the same Tier-2 card registry. The
OpenUI language is not required at runtime; the typed spec is the safe fallback described in
the plan.

- `packages/shared` — Zod schemas for window, cross-window, strategy, proposals, and agent runs.
- `backend` — CoinGecko client, analytics engine, cache, stores, billing, workers, agent runtime.
- `web` — Panelo-based dashboard with chat, proposal cards, agent inspector, and React Bits motion.

## Run locally

Requirements: Node.js 20+, npm, and a CoinGecko Pro API key. An OpenRouter key is needed for
the chat route.

```bash
npm --prefix packages/shared run build
cp .env.example .env          # add COINGECKO_API_KEY, DATABASE_URL, OPENROUTER_API_KEY
npm --prefix backend run dev  # http://localhost:8080
npm --prefix web run dev      # http://localhost:3000
```

Open http://localhost:3000/dashboard/chat. The page creates a demo user on first load.

Try the API directly:

```bash
KEY=$(curl -sX POST http://localhost:8080/users -H 'content-type: application/json' -d '{}' \
  | python3 -c 'import sys,json; print(json.load(sys.stdin)["apiKey"])')

curl -s "http://localhost:8080/search/resolve?symbol=JUP" -H "x-api-key: $KEY"

curl -sX POST http://localhost:8080/analytics/windows/compare \
  -H "x-api-key: $KEY" -H 'content-type: application/json' \
  -d '{
    "network":"solana",
    "address":"JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    "symbol":"JUP",
    "from":"2026-11-15T00:00:00.000Z",
    "to":"2026-12-15T00:00:00.000Z",
    "timeframe":"hour",
    "tz":"UTC",
    "windowA":{"startMinute":240,"endMinute":540,"label":"04-09"},
    "windowB":{"startMinute":1080,"endMinute":1260,"label":"18-21"},
    "metrics":["return"],
    "refresh":false
  }'
```

## Environment

| Variable | Where | Purpose |
|---|---|---|
| `COINGECKO_API_KEY` | backend | CoinGecko Pro key; never sent to the browser |
| `COINGECKO_BASE_URL` | backend | Defaults to `https://pro-api.coingecko.com/api/v3` |
| `DATABASE_URL` | backend | Postgres; JSON files are used when empty |
| `OPENROUTER_API_KEY` | web + backend | OpenRouter key for the chat agent and `/agent/runs` |
| `OPENROUTER_CHAT_MODEL` | web | Chat model; defaults to `meta/muse-ember-1.1:free` |
| `AGENT_MAX_STEPS` | backend | Tool-loop cap; defaults to 6 |
| `NEXT_PUBLIC_API_URL` | web | Backend base URL |
| `BILLING_ADMIN_SECRET` | backend | Enables the demo credit-grant route |

See [`.env.example`](.env.example) for the full list.

## API surface

Public:

- `GET /health`
- `GET /endpoints` — self-documenting API catalog

Authenticated:

- `POST /users`, `GET /users/me`, `POST /users/rotate-key`
- `GET /search?q=`, `GET /search/resolve?symbol=`
- `POST /analytics/windows/compare`
- `POST /analytics/windows/cross`
- `POST /analytics/strategies/test`
- `GET /analytics/presets`
- `GET /analytics/runs/:id`
- `GET /analytics/share/:slug` — public, read-only saved result
- `POST /agent/runs`, `GET /agent/runs`, `GET /agent/runs/:id`
- `GET|POST /analytics/analyses`, `PATCH|DELETE /analytics/analyses/:id`
- `GET|POST /analytics/strategies`, `PATCH|DELETE /analytics/strategies/:id`
- `POST /analytics/strategies/:id/run`
- `POST /wallets`, `GET /wallets`, `DELETE /wallets/:id`
- `POST /briefs`, `GET /briefs/latest`, `GET /briefs/:id`
- `GET /billing/status`, `GET /billing/ledger`, `POST /billing/consume`
- Watchlist, alerts, devices, widget, and realtime routes

## Tests

```bash
npm --prefix packages/shared test
npm --prefix backend test
npm --prefix web run typecheck
npm --prefix web run build
npm --prefix web run audit:ui
```

Backend tests cover citation integrity, collector output, narrative validation, billing
idempotency, token resolution, and the analytics engine (`compareWindows`, `runStrategy`,
`bucketByLocalDay`, `aggregateWindow`).

## Status

Working today:

- Chat surface with an AI SDK v7 agent and typed tools.
- Autonomous `/agent/runs` tool loop with a persisted work log, citations, and proposals.
- Inline proposal cards for alerts, briefs, and watchlist adds. Nothing changes until approval.
- Alert worker creates a monitor run and a brief proposal on every trigger.
- Agent inspector at `/dashboard/agent` and React Bits motion in the chat surface.
- Window comparison, cross-window conditional analysis, and spot strategy backtests.
- Deterministic analytics engine with bootstrap confidence intervals, baselines, and
  data-quality badges.
- Postgres and JSON storage paths, including an analytics cache and saved analyses/strategies.
- Public share pages for saved analyses and strategies.
- Solana mint resolution, including wrapped SOL.
- Panelo-based dashboard that passes `npm run audit:ui` with zero errors.

Next, in priority order:

1. On-chain USDC top-up verification.
2. More timezones and session presets (Asia, Europe, US).
3. A two-minute demo video.

## Hackathon submission answers

**Link to your submission:** https://tail-brief-web.vercel.app/ — live product. Replace this with the final Superteam Earn submission URL after submitting.

**Tweet link:** TBD — add the public X post URL after posting.

**Public GitHub repository:** https://github.com/uuzor/Solana-briefing-agent

**Demo video:** TBD — add a public YouTube, Loom, or X link, three minutes maximum.

**Project name and one-line pitch:** CoinDayTime — See what time does to price. A chat-first AI agent that answers time-of-day questions about Solana tokens with deterministic, cited analytics.

**Team members' X handles:** TBD — add before submitting.

### What role does CoinGecko API play in your project?

CoinGecko API is the only market-data source. The agent resolves Solana mints through CoinGecko onchain token metadata and pulls hourly OHLCV candles for every window comparison, conditional rule, and strategy backtest. Each result stores the exact endpoint, request parameters, fetch time, and source URL; briefs also keep a response hash. That lets every number in the UI link back to the CoinGecko call that produced it. The app uses the Analyst/pro API for Solana token metadata, onchain token prices, pool data, wallet balances and PnL, and onchain OHLCV. The analytics engine buckets those candles by timezone, computes confidence intervals and baselines, and caches deterministic results. The UI shows “Data by CoinGecko API” wherever market data appears.

### How does your project use Solana?

- Resolves Solana SPL mints, including wrapped SOL, to CoinGecko token IDs.
- Runs every comparison and backtest on Solana token pairs and onchain pool candles.
- Tracks Solana wallet addresses and includes their balances, PnL, and trades in cited briefs.
- Proposes Solana-native actions — watchlist adds, price alerts, and fresh briefs — that only execute after the user approves the exact request body.
- Defaults the demo to JUP, BONK, SOL, and USDC on Solana.
- Next step: USDC top-ups and onchain subscription settlement.

### Any feedback on building with CoinGecko API?

**What worked well:** the Analyst plan and onchain endpoints cover both major assets and long-tail Solana tokens; hourly OHLCV range data is reliable enough for deterministic backtests; the `x-cg-pro-api-key` header is simple; the docs and Agent Skill made the first call fast.

**What was harder:** onchain and coin endpoints use different response shapes; long OHLCV ranges need pagination and limit handling; rate-limit and cache behavior are not always obvious; metadata for brand-new Solana mints can lag. A typed OpenAPI schema or a unified “token → candles” endpoint would remove most of the glue code.

### Anything else?

- Live app: https://tail-brief-web.vercel.app/
- API health: https://tail-brief-api.vercel.app/health
- API catalog: https://tail-brief-api.vercel.app/endpoints
- Architecture: Next.js 16 chat UI, Express API, Postgres/Neon, typed Zod contracts in `packages/shared`, and an OpenRouter tool loop.
- Tests: 27 shared tests, 17 backend tests, web typecheck and production build pass.
- The model never writes the numbers. The backend computes them; the UI renders typed artifacts; every card keeps its citation.

## More docs

- [Product idea](docs/IDEA.md)
- [Data and delivery](docs/DATA-AND-DELIVERY.md)
- [Delivery format](docs/DELIVERY-FORMAT.md)
- [App plan](docs/APP-PLAN.md)
- [Storage policy](docs/STORAGE-POLICY.md)
- [Backend API catalog](backend/README.md)

Data by CoinGecko API.
