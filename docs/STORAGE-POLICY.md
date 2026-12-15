# Storage vs cache policy

## The rule

Use the cheapest tier that still survives the next request:

1. **Durable Postgres** (`DATABASE_URL`, Neon) for **closed, append-only time series** and **user state**. Fetch a range once, merge it, reuse it forever. Refresh only the open tail.
2. **In-memory TTL cache** for **live values that are superseded in seconds or minutes** — spot price, wallet balances, pool reserves, current safety metadata.
3. **JSON fallback** (`data/db.json`, `data/history.json`) only when `DATABASE_URL` is empty. It keeps local development and a single-machine demo working without Neon.

The history store uses the `history_series` table keyed by `kind:network:subject:interval` (with `PostgresHistoryStore`). `HistoryStore` keeps the same key and coverage-segment contract for the JSON fallback, so the service API is unchanged.

## What goes where

| Data | Tier | Why | Refresh / retention |
|---|---|---|---|
| Closed OHLCV candles (`day`, `hour`, `minute`) | **Durable Postgres** (`history_series`) | A closed candle never changes. Re-fetching a year of daily candles on every request is pure waste. | Fetch missing ranges once; keep indefinitely; refresh only the last 2 candles. |
| Historical trades, holders chart, liquidity events | **Durable Postgres** (same table, future kinds) | Append-only event/time-series data. | Fetch once; merge by timestamp. |
| Wallet snapshots | **Durable Postgres** (`wallet_snapshots`) | Needed for the widget, daily summary, audit, and Realtime. | One snapshot per wallet per refresh; latest retained. |
| Generated briefs, citations, deliveries, AI runs | **Durable Postgres** (`briefs`, `brief_items`, `citations`, `deliveries`, `ai_runs`) | The brief is the product record; citations must remain auditable and deliveries need retry history. | Keep indefinitely; payload JSONB is canonical, normalized tables are for queries. |
| User interests / personalization | **Durable Postgres** (`user_profiles`, `interest_tags`, `user_interests`, `user_token_interests`, `user_exclusions`) | Declared interests are user state and must survive restarts; they drive the brief’s relevance universe. | Keep; update on onboarding/settings. |
| Daily summaries / alert history | **Durable Postgres** (`users.last_daily_summary_at`, `alerts.last_triggered_at`) | Must survive restarts and support "what happened". | Retain; no re-computation needed. |
| Token info / pools / issuer metadata | **Hybrid** (TTL now, persist next) | Changes slowly but not immutable. Re-fetching is expensive. | Current TTL: info 5 min, pools 60 s. Next step: persist last good value and serve stale on upstream failure. |
| Spot price | **In-memory TTL only** | Changes every second; a durable price would be immediately stale. | 20 s. Never write to history. |
| Wallet balances / PnL / trade tail | **In-memory TTL**, with durable `wallet_snapshots` | The live numbers are mutable; the snapshot is the durable record. | Balances 30 s, PnL 5 min, trades 15 s. |
| Top holders / current safety snapshot | **In-memory TTL** | Current risk state changes; the derived score is stored with the response citation. | 5 min. |

## OHLCV endpoint contract

`GET /token/:address/ohlcv?timeframe=day|hour|minute&from=...&to=...&limit=...`

- `from` / `to` accept ISO 8601 or epoch seconds.
- With no `from`, the range is the last `limit` candles.
- `day`: max 5 years, `hour`: max 2 years, `minute`: max 7 days.
- Up to 20 upstream pages per request; each page is up to 1,000 candles.
- The response says exactly what happened:
  - `source: "store"` — 0 upstream pages; all requested candles came from disk.
  - `source: "upstream"` — the range was new and fetched.
  - `source: "mixed"` — some candles were stored, some were fetched.
- `fetchedPages: 0` is the proof that history was not requested twice.
- Sparse or empty upstream windows are marked covered, so the same closed range is not asked for again.
- The open tail is refreshed with a 2-candle overlap (`HISTORY_OVERLAP_CANDLES`); closed history is never re-requested.

## Measured behavior

Tested against the live CoinGecko Analyst key on 2026-12-14 with JUP:

| Request | First call | Second call | After restart |
|---|---|---|---|
| Daily, 1 year (366 points) | `source: upstream`, `fetchedPages: 3` | `source: store`, `fetchedPages: 0` | `source: store`, `fetchedPages: 0` |
| Hourly, 60 days (1,369 points) | `source: upstream`, `fetchedPages: 2` | `source: store`, `fetchedPages: 0` | persisted |
| Minute, 1 day (137 sparse points) | `source: upstream`, `fetchedPages: 1` | `source: store`, `fetchedPages: 0` | persisted |

`/health` reports `history: { series, points, bytes }`; `bytes` is the `history_series` table size. The same contract is served by `PostgresHistoryStore` (Postgres) and `HistoryStore` (JSON fallback).

## Neon Realtime

`wallet_snapshots` has `wallet_id` as its primary key, giving Realtime a stable replica identity. `GET /realtime/wallet-snapshots` seals a `SELECT` scoped to the authenticated user and returns a short-lived capability; the client subscribes with the Neon Realtime SDK. Writes through `PostgresStore.setWalletSnapshot` are the source of the stream, so the widget can update without polling.

## Limits and next steps

- `HISTORY_MAX_POINTS_PER_SERIES` caps a single series at 200,000 points (oldest points are dropped first).
- Minute history is sparse on the token-level endpoint; treat it as recent context, not a complete tape.
- Native SOL (`So111...`) has almost no token-level OHLCV; use a regular SPL token for history tests.
- For production scale, add a per-endpoint credit budget and tune `HISTORY_MAX_POINTS_PER_SERIES`. The store already talks in terms of series + coverage segments, so retention changes are localized.
