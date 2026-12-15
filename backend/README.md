# Solana Briefing — backend

TypeScript/Node backend that proxies CoinGecko (the API key never leaves the server),
caches responses, stores a **per-user watchlist and alerts** in Postgres (with a JSON
fallback), and runs a polling worker that sends FCM pushes when a rule fires. No webhooks
needed.

## Why a backend
The mobile app must never hold the CoinGecko key. Every call goes through this server,
which adds `x-cg-pro-api-key` from `COINGECKO_API_KEY`.

## Multi-tenant model
1. `POST /users` creates a user and returns an `apiKey` **once** (only its SHA-256 hash is stored).
2. Send `Authorization: Bearer <apiKey>` (or `x-api-key`) on every user endpoint.
3. Each user has their own watchlist, alerts and devices. Cross-user reads/deletes return
   `404`, and reusing another user's device token returns `409 device_in_use`.
4. `GET /users/me` returns profile + counts; `POST /users/rotate-key` rotates the key.

## Run
```bash
cd backend
npm install
cp ../.env.example ../.env   # then put your real key in ../.env
npm run dev                  # tsx watch
# or
npm run build && npm start
npm test                     # builds shared + backend, runs collector/API tests
```

Health check: `GET http://localhost:8080/health`

## Persistence
- With `DATABASE_URL` set, the backend uses `PostgresStore` and `PostgresHistoryStore`.
  The schema in `src/db/schema.ts` is applied at boot (`src/db/migrate.ts`); run
  `npm run db:migrate` after `npm run build` to apply it without starting the server.
- With `DATABASE_URL` empty, it falls back to `JsonStore` (`data/db.json`),
  `HistoryStore` (`data/history.json`), `JsonBriefStore` (`data/briefs.json`,
  `data/interests.json`), and `JsonBillingStore` (`data/billing.json`).
- Tables: `users`, `devices`, `watchlist`, `alerts`, `wallets`, `wallet_snapshots`,
  `token_snapshots`, `history_series`, `briefs`, `brief_items`, `citations`, `deliveries`,
  `ai_runs`, `user_profiles`, `interest_tags`, `user_interests`, `user_token_interests`,
  `user_exclusions`, `subscriptions`, `credit_accounts`, `credit_ledger`, `payments`.
- `GET /health` reports the active `store` (`postgres` or `json`) and whether Realtime is
  `enabled`.

## Endpoints
Public:
| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | uptime, cache stats, global counts, push mode |
| GET | `/endpoints` | full API catalog: every route with request/response params and examples |
| GET | `/search?q=bonk&limit=10` | coin search with icons, 24h price, and exact-symbol ranking; `symbol=BONK` also works |
| GET | `/token/:address/security?network=solana` | GT score, mint/freeze authority, top-10 share, liquidity, flags, our score/verdict |
| GET | `/token/:address/exit-quote?amount=1000` | estimated exit value, price impact, net USD (or `?amountUsd=500`) |
| GET | `/token/:address/ohlcv?timeframe=day&from=2025-12-12&to=2026-12-12` | persistent OHLCV history; only missing ranges are fetched |

### History store
Closed OHLCV candles are persisted in the `history_series` table (Postgres) or
`data/history.json` when the JSON fallback is active. The first request for a range fetches
it from CoinGecko; later requests are store-only and return `fetchedPages: 0`. Only the open
tail is refreshed, with a 2-candle overlap. See `docs/STORAGE-POLICY.md`.

Authenticated (`Authorization: Bearer <apiKey>`):
| Method | Path | Purpose |
|---|---|---|
| POST | `/users` | register; returns `apiKey` once (no auth required) |
| GET | `/users/me` | profile + watchlist/alert/device counts |
| POST | `/users/rotate-key` | rotate the API key |
| POST | `/briefs` | build a deterministic, fully cited brief from wallet + watchlist + declared interests + tokenized stocks |
| GET | `/briefs?limit=&status=&kind=` | the user's brief history |
| GET | `/briefs/latest` | latest ready brief |
| GET | `/briefs/:id` | one brief with metrics and citations |
| PATCH | `/briefs/:id/narrative` | persist validated AI summary/why lines and an `ai_runs` audit row |
| GET | `/billing/status` | plan, credit balance, period, entitlements |
| GET | `/billing/ledger?limit=` | credit grant/consume history |
| POST | `/billing/consume` | idempotently spend credits (AI narrative) |
| POST | `/billing/grant` | admin/demo grant + Pro activation; needs `x-billing-admin-secret` |
| GET | `/watchlist?enrich=none\|price\|security` | the user's watchlist, optionally priced / safety-scored |
| POST | `/watchlist` | **one call** to watch a token by `address`, `coinId`, or `symbol`; optionally create alerts |
| PATCH | `/watchlist/:id` | update note / symbol / name |
| DELETE | `/watchlist/:id` | remove a watchlist item |
| GET | `/alerts?network=&address=` | the user's alerts |
| POST | `/alerts` | create an alert (seamless: device + metadata auto-resolved) |
| DELETE | `/alerts/:id` | delete an alert |
| POST | `/wallets` | add a tracked wallet; validates + fetches first snapshot (balances, PnL, trades) |
| GET | `/wallets?deviceToken=` | list tracked wallets with value / 24h change / biggest move |
| GET | `/wallets/:id` | full snapshot: tokens, trades, PnL |
| PATCH | `/wallets/:id` | update label / device association |
| DELETE | `/wallets/:id` | stop tracking |
| POST | `/wallets/:id/refresh` | force a refresh now |
| GET | `/widget?deviceToken=` | total value, 24h change, biggest move for the device's wallets |
| GET | `/realtime/wallet-snapshots` | short-lived sealed Neon Realtime capability for the user's wallet snapshots |
| GET | `/devices` | the user's devices (tokens masked) |
| POST | `/devices` | register an FCM device token |
| DELETE | `/devices/:token` | remove a device |

### Seamless flows
- **Watch + alerts in one call:**
  ```json
  POST /watchlist
  {
    "address": "…", "network": "solana", "note": "my bag",
    "deviceToken": "…",                      // optional
    "alerts": [
      { "type": "holder_share_above", "threshold": 50 },
      { "type": "mint_authority_change" }
    ]
  }
  ```
  If `deviceToken` is omitted, the user's most recent device is used. Symbol/name are filled
  from CoinGecko when missing.
- **`POST /alerts`** — `deviceToken` is optional (uses the latest device), an unknown token is
  auto-registered, symbol/name are auto-filled, and the token is auto-added to the watchlist
  (`addToWatchlist` defaults to `true`).

### Brief collector
`POST /briefs` is deterministic and synchronous; it does not call an LLM.

1. Load the user's interest profile (`user_profiles`, `user_interests`,
   `user_token_interests`, `user_exclusions`), watchlist, and selected wallet snapshot.
2. Refresh the wallet snapshot if missing or older than `WALLET_REFRESH_INTERVAL_MS`.
3. Fetch token info/pools for up to 8 watchlist + specific-token refs, batch market data by
   CoinGecko coin id, and expand declared tags through `/coins/markets` categories.
4. Rank movers by wallet materiality and interest weight, cap each tag at 2 items, apply
   exclusions, add a cited tokenized-stock section from
   `/coins/markets?category=tokenized-stock`, and add a small discovery section.
5. Build metrics with a citation for every number, validate the canonical `Brief` JSON, and
   persist `briefs.payload` plus normalized `brief_items` and `citations` rows.

Sections: `wallet`, `movers`, `interests`, `rwa`, `safety`, `discovery`. Every metric carries a
`citationId`; the shared `BriefSchema` rejects unknown metric/citation references.

### AI narrative
The Next.js BFF (`web/src/app/api/briefs/[id]/narrate/route.ts`) owns the OpenRouter call and
credit consumption. It sends only metric ids, labels, and values to the model, requires prose
without digits, validates every returned `metricId`, then writes the result through
`PATCH /briefs/:id/narrative`. The backend re-validates the narrative, stores it in
`briefs.payload`, and appends an `ai_runs` row with provider, model, token usage, latency, and
status. Free users and provider failures receive a deterministic fallback narrative, which is
persisted with `status: skipped` or `failed` and never consumes a credit.

### Pro credits
- `GET /billing/status` returns the plan, balance, lifetime granted/used, period, and
  entitlements. Free defaults to one wallet, ten watchlist items, no AI narrative; Pro adds
  five wallets, one hundred watchlist items, realtime alerts, and AI narrative.
- `POST /billing/consume` atomically subtracts credits. Pass `idempotencyKey` (use the brief id)
  so a retried AI call does not charge twice. Insufficient balance returns `402 insufficient_credits`.
- `POST /billing/grant` is disabled unless `BILLING_ADMIN_SECRET` is set. It requires both the
  user API key and `x-billing-admin-secret`. Use `{ "plan": "pro" }` to activate 30 days and
  grant `BILLING_PRO_CREDITS` (default 100) for the demo.
- The ledger is append-only: `credit_ledger` stores every delta with `balance_after`, reason,
  reference, and optional idempotency key. `credit_accounts` holds the fast balance.
- USDC quote/verify is intentionally not wired yet. It will call the same `grantCredits` path
  once `USDC_RECIPIENT` and `USDC_MINT` are set.

### Alert types
`mint_authority_change`, `freeze_authority_change`, `holder_share_above` (threshold = %),
`liquidity_below_usd` (threshold = USD), `liquidity_drop_pct` (threshold = %),
`price_above`, `price_below` (threshold = USD).

### Multi-wallet tracking
Add every wallet once with `POST /wallets`; the backend does the rest.
- **First snapshot:** validates the address, stores it against the user (and optional
  `deviceToken`), then fetches balances, PnL and recent trades in one pass.
- **Refresh worker:** every `WALLET_REFRESH_INTERVAL_MS` (default 3 min) it re-fetches each
  wallet, compares it with the previous snapshot, and pushes when it sees a new large trade
  (`WALLET_LARGE_TRADE_USD`), a token crossing `WALLET_CONCENTRATION_PCT`, or a token that
  just entered the portfolio. Events are batched per wallet and rate-limited by
  `WALLET_ACTIVITY_COOLDOWN_MS`.
- **Daily summary:** once per `DAILY_SUMMARY_INTERVAL_MS` (default 24h; hour configurable with
  `DAILY_SUMMARY_HOUR_UTC`) it sends total value, 24h change and the biggest mover per wallet.
  The first summary after the first wallet is added acts as the baseline.
- **Widget:** `GET /widget` returns one compact object — `totalValueUsd`, `change24hUsd`,
  `change24hPct`, `biggestMove`, and per-wallet rows. It reads persisted snapshots and only
  refreshes when older than `WIDGET_MAX_STALE_MS`, so the widget never calls CoinGecko itself.

### Neon Realtime
`GET /realtime/wallet-snapshots` returns `{ sealed, url, db }`. `sealed` is a short-lived
capability over a `SELECT` scoped to the authenticated user's `wallet_snapshots`. The client
subscribes with the Neon Realtime SDK and receives row changes without polling. The database
URL and Realtime secret never leave the backend. The route returns `503 realtime_unavailable`
when `NEON_REALTIME_URL` or `NEON_REALTIME_SECRET` is missing.

## Caching
In-process TTL cache with request coalescing: prices ~20s, token info ~5m, pools ~60s,
top holders ~5m, wallet balances ~30s, wallet PnL ~5m, wallet trades ~15s. This protects the
rate limit and keeps the demo fast.

## Workers
- **Alert poller** (`POLL_INTERVAL_MS`): loads all users' active alerts, groups by token (one
  fetch per token per tick, shared across users), builds a snapshot (mint/freeze authority,
  top-10 share, liquidity, price), evaluates each rule, and sends an FCM push. A per-alert
  cooldown (`ALERT_COOLDOWN_MS`) prevents notification spam.
- **Wallet worker** (`WALLET_REFRESH_INTERVAL_MS`): refreshes every tracked wallet, detects
  unusual activity, and emits the per-user daily summary. Wallet activity has its own cooldown
  (`WALLET_ACTIVITY_COOLDOWN_MS`).

## FCM
Set `FCM_SERVICE_ACCOUNT_JSON` (path or JSON) and optionally `FCM_PROJECT_ID`. Without
it the worker runs in **dry-run** mode and logs the pushes it would send.

## Deploy to Fly.io
Live: **https://tail-brief-api.fly.dev** (health: `/health`).

The repo ships `backend/Dockerfile`, `.dockerignore` and `backend/fly.toml`
(app `tail-brief-api`, region `sjc`, 512MB, volume `briefing_data` mounted at `/data`).
The Docker build uses the repo root as context so it can include `packages/shared`.

From the repo root:
```bash
flyctl auth login                       # or: export FLY_API_TOKEN=...
flyctl apps create tail-brief-api       # change the name if it is taken
flyctl volumes create briefing_data --region sjc --size 1 --app tail-brief-api
grep -E '^(COINGECKO_API_KEY|DATABASE_URL|DATABASE_URL_UNPOOLED|NEON_REALTIME_URL|NEON_REALTIME_SECRET)=' .env | flyctl secrets import --app tail-brief-api
flyctl deploy . --config backend/fly.toml --dockerfile backend/Dockerfile --remote-only --app tail-brief-api
curl https://tail-brief-api.fly.dev/health
```

- If the app name is taken, change `app` in `fly.toml` and use the same name in every command.
- Keep **one** machine only for the JSON fallback; Postgres removes the single-file constraint.
  `min_machines_running = 1` keeps the pollers alive; `auto_stop_machines` only stops extra machines.
- If you change `primary_region`, create the volume in the same region.
- Optional: add `FCM_SERVICE_ACCOUNT_JSON` to secrets for real pushes.

## Notes
- Store is Postgres (`PostgresStore`, `PostgresHistoryStore`) with a JSON fallback
  (`JsonStore`, `HistoryStore`) when `DATABASE_URL` is empty.
- Wallet snapshots are stored compactly (priced holdings + top 50 trades) so the store stays
  small; the widget and daily summary read those snapshots.
- API keys are random 24-byte strings stored only as SHA-256 hashes; raw keys are shown once.
- Scores/verdicts and exit quotes are computed here, not CoinGecko fields; responses say so.
- Every data response includes `asOf`, `attribution: "Data by CoinGecko API"` and `sources`.
- The CoinGecko key is never logged. Push tokens are masked in logs and in `GET /devices`.
