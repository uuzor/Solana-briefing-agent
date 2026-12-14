# Data access + delivery plan (tested against the live API)

Tested 2026-12-14 with the `.env` pro key (never printed). Conclusion: **all data we need is
available on the Analyst key, but delivery must be cache-first — the API must never be called from
the render path.**

## 1. Tested endpoint matrix

### Keyless (`api.coingecko.com`, no key)
| Endpoint | Status | Use |
|---|---|---|
| `/rwas/list` | 200 | full RWA universe (stocks/ETFs/commodities) |
| `/rwas/markets` | 200 | aggregate tokenized price/mcap/vol/24h per underlying |
| `/rwas/issuers/list` | 200 | 34 issuers |
| `/rwas/issuers/{id}` | 200 | issuer mcap/vol + **tokens with `platforms` map** |
| `/rwas/{id}` | 200 | metadata only (no tokens/prices) |
| `/search/trending` | 200 | trending |
| GeckoTerminal `/simple/networks/solana/token_price/{a}` | 200 | token price by address |
| GeckoTerminal `/networks/solana/tokens/{a}/info` | 200 | name/logo/socials/coingecko id |
| GeckoTerminal `/networks/solana/trending_pools` | 200 | movers |
| GeckoTerminal `/networks/solana/pools/{p}/ohlcv/{tf}` | 200 | candles |

Keyless is **rate-limited hard** (observed 429 after ~6–8 rapid calls). Dev only.

### Pro (`pro-api.coingecko.com`, `x-cg-pro-api-key`)
| Endpoint | Status | Use |
|---|---|---|
| `/news` | 200 | headlines + `related_coin_ids` |
| `/insights?coin_id=…` | 200 | per-coin insights + `related_coin_ids` |
| `/rwas/{id}/tickers` | 200 | **per-issuer/venue prices, spread, mcap, trade_url** |
| `/onchain/pools/megafilter?networks=solana` | 200 | screen pools |
| `/onchain/networks/solana/tokens/{a}/top_holders` | 200 | holder concentration |
| `/onchain/wallets/{w}/balances?networks=solana` | 200 | **already-priced holdings** |
| `/onchain/wallets/{w}/pnl?networks=solana` | 200 | realized/unrealized PnL |
| `/onchain/networks/solana/tokens/{a}/info` | 200 | safety metadata |

## 2. Response shapes (trimmed — these drive the schema)

**Wallet balances** — one call already gives price, value, 24h change and liquidity:
```json
{"data":{"attributes":{
  "wallet_address":"…","total_value_usd":"…","total_holdings":246,
  "networks":[{"network":"solana","value_usd":"…","holdings":246,"last_updated_at":"…"}],
  "balances":[{"network":"solana","address":"…","token_type":"spl","name":"USD Coin",
    "symbol":"USDC","coingecko_coin_id":"usd-coin","balance":"1698514829.45",
    "price_usd":"1.0008","value_usd":"…","h24_price_change_percentage":"-0.03",
    "total_reserve_in_usd":"296244670.0"}]}}}
```
**Wallet PnL:** `total_realized_pnl_usd`, `total_unrealized_pnl_usd`, `token_stats[]` (per-token).
Caveat: fresh/uncosted wallets return zeros — degrade to "no cost basis" instead of "0 PnL".

**News:** `{title,url,image,author,posted_at,type,source_name,related_coin_ids[]}`.
**Insights:** `{title,description,related_coin_ids[],posted_at}`.

**RWA tickers** (`/rwas/nvidia/tickers`) — the issuer/venue/premium layer:
```json
{"name":"Nvidia","tickers":[{"base":"NVDAB","target":"USDT",
  "market":{"name":"Binance","identifier":"binance"},
  "last":128.26,"converted_last":{"usd":128.19},"volume":252970.5,
  "bid_ask_spread_percentage":0.0178,"coin_id":"nvidia-bstocks",
  "coin_mcap_usd":193148110.6,"trade_url":"…","is_stale":false}]}
```
**RWA issuer** (`/rwas/issuers/{id}`): `{id,name,market_cap,market_cap_change_24h,volume_24h,
tokens:[{id,symbol,name,platforms:{network:address}}],updated_at}`.
**RWA markets:** `{id,symbol,name,asset_type,tokenized_market_data:{current_price,market_cap,
total_volume,high_24h,low_24h,price_change_percentage_24h,…}}`.

**Top holders:** `holders:[{rank,address,label,amount,percentage,value}]`.

## 3. Solana RWA universe (measured)
- **34 issuers** total. Most are **not** on Solana: Coinbase 281 tokens → all `base`; Dinari → EVM;
  Robinhood 211 → its own chain.
- **xStocks: 906 tokens, 842 on `solana`.** **Ondo: 481 tokens, 480 on `solana`.**
- ⇒ **~1,300+ Solana-listed tokenized-equity tokens** across 2 major issuers, with several issuers
  per underlying (e.g. NVDA as xStock vs Ondo) → the cross-issuer spread wedge is real.

## 4. Delivery architecture (the part that must not be "nasty")

```
cron ingest ──▶ store (SQLite/Postgres) ──▶ compute (deterministic) ──▶ Brief JSON
                     ▲                                                    │
             raw responses (audit/citations)                    ┌─────────┼─────────┐
                                                                web     telegram    email
```
Rules:
1. **Cache-first. The API is never called while rendering.** Ingest writes the store; briefs are
   assembled from the store. A cold render degrades to "stale, as of …", never to an error.
2. **Deterministic numbers, LLM prose only.** All prices, PnL, spreads, scores are computed in code
   and stored as `Metric`s. The LLM writes connective prose *around* those metrics; it never emits a
   number. This kills hallucinated delivery.
3. **Every metric carries a citation** `{endpoint, params, fetched_at, source_url}`; renderers show
   it inline. One canonical `Brief` object feeds all channels.

### Store tables
`rwa_underlyings`, `rwa_issuers`, `rwa_tokens_solana` (filter `platforms.solana`), `rwa_tickers`,
`prices`, `pools`, `wallet_snapshots`, `news`, `insights`, `safety`.

### TTLs / batching
| Data | TTL | Notes |
|---|---|---|
| RWA universe / issuers | 24h | paginate `/rwas/markets` |
| `/rwas/{id}/tickers` (tracked underlyings) | 5–15 min | only top N underlyings |
| Solana token prices | 1–5 min | batch addresses in one `token_price` call |
| Wallet snapshot | 60–300s | per active user, on schedule |
| News / insights | 5–15 min | store `related_coin_ids` |
| Token info / top holders (safety) | 1–24h | per tracked token |

Also: token-bucket per endpoint class, exponential backoff, **circuit breaker on 429**, and a
per-endpoint credit budget. Batch with comma-separated addresses; use `tokens/multi`.

### Brief schema (v0)
```json
{
  "brief_id": "…", "generated_at": "…", "as_of": "…",
  "wallet": {"address": "…", "total_value_usd": 0, "change_24h_pct": 0},
  "summary": "prose written from metrics only",
  "sections": [
    {"type":"movers","items":[{"symbol":"SOL","value_usd":0,"change_24h_pct":0,"ref":"m1"}]},
    {"type":"rwa","items":[{"underlying":"NVDA","issuer":"xStocks","venue":"…","price":0,
       "spread_bps":0,"liquidity_usd":0,"ref":"m2"}]},
    {"type":"safety","items":[{"symbol":"…","gt_score":0,"top10_pct":0,
       "flags":["mint_authority"],"ref":"m3"}]},
    {"type":"news","items":[{"title":"…","url":"…","price_move_since_pct":0,"ref":"m4"}]}
  ],
  "citations": [{"id":"m1","endpoint":"/onchain/wallets/{w}/balances","params":{"networks":"solana"},
                 "fetched_at":"…","source_url":"…"}],
  "attribution": "Data by CoinGecko API"
}
```

### Channel rules
- **Web**: full brief, inline citation superscripts, shareable, "Data by CoinGecko API" footer.
- **Telegram**: 5–8 lines max, top 3 moves + one RWA line + deep link to the web brief; no tables
  (Telegram has no table support), escape markdown, attach one chart image.
- **Email**: HTML mirror of the same schema.
- Always show an **"as of" timestamp** and a stale badge when serving cached data.

## 5. What "premium" means (be precise)
We can compute **cross-issuer / cross-venue spread** purely from CoinGecko (`/rwas/{id}/tickers`:
compare `converted_last.usd` per `coin_id`). Premium **to the real share price** needs an equity
price source (allowed: "other APIs fine") — do not claim it from CoinGecko alone.

## 6. Open items to confirm with the key
- Wallet PnL behaviour for fresh wallets (zero vs null) → choose fallback copy.
- Telegram bot API rate limits + message formatting.
- Confirm `/rwas/{id}/tickers` stays in-plan (it returned 200 today).

## 7. Pro API review (full surface, plan-gated) — reviewed 2026-12-14
`/key` (validated): **plan "Other" (Analyst access), 500 req/min, 500,000 credits/month**,
8 used. Headroom is generous — so the delivery constraint is **latency/consistency, not raw
limits**. Still cache-first, but we can afford on-demand enrichment.

### Newly adopted endpoints (all 200 on our key)
| Endpoint | Gate | Product use |
|---|---|---|
| `/key` | Basic+ | **budget + circuit breaker**: read remaining credits, set TTLs |
| `/coins/megafilter` | Analyst+ | movers / watchlist discovery in **one** call (mcap, vol, fdv, price-change, category, exchange, platform filters) |
| `/coins/top_gainers_losers?duration=24h&top_coins=all\|300` | Analyst+ | movers section (`top_coins` = `all` or numeric like `300`; arbitrary values 400) |
| `/coins/list/new` | Analyst+ | "new listings" / early-signal section |
| `/onchain/categories` (+ `/{id}/pools`) | Analyst+ | narrative heat (volume change %, reserve, tx count) |
| `/onchain/networks/solana/tokens/{t}/holders_chart?days=7` | Analyst+ | holder **trend** (safety), not just a static snapshot |
| `/onchain/networks/solana/pools/{p}/liquidity_events` | Analyst+ | **rug / liquidity-pull detection** (`kind: add\|remove`) |
| `/onchain/networks/solana/tokens/{t}/trades` (+ `/range`, `/top_traders`) | Analyst+ | flow / smart-money signals |
| `/onchain/networks/solana/tokens/{t}/ohlcv/{tf}` | Analyst+ | token-level candles (multi-pool) |
| `/global/fear_and_greed_chart?days=7` | Analyst+ | one-line macro context |
| `/coins/{id}/history?date=DD-MM-YYYY` | Basic+ | point-in-time price for "price when X happened" |

> RWA data-model note: `/rwas/{id}` returns **metadata only** (no `tokens`) in practice, despite
> the overview wording. Use `/rwas/issuers/{id}` for per-issuer tokens + `platforms`, and
> `/rwas/{id}/tickers` for per-venue prices/spreads.

### Real-time (WebSocket, included on Basic+)
6 channels: `CGSimplePrice` (C1), `OnchainSimpleTokenPrice` (G1), `OnchainTrade` (G2),
`OnchainOHLCV` (G3), `OnchainNewToken` (G4, **Analyst+**), `OnchainPoolStats` (G5).
Max 100 token/pool subscriptions per channel per socket. Use for Pro real-time alerts instead of
polling (cuts rate-limit pressure and latency).

### Enterprise-only — do NOT plan on these (we have Analyst)
`/onchain/simple/token_price/multi` (cross-network batch), `/onchain/tokens/multi`,
all `*_supply_chart*` endpoints. ⇒ batch **per network** (fine for Solana-only).

### Revised delivery stance
Cache-first still wins for UX and burst safety, but with 500 rpm / 500k credits:
- **Real-time** alerts → WebSocket (C1/G1/G2/G3/G5), not polling.
- **Movers/narratives** → `/coins/megafilter`, `/coins/top_gainers_losers`, `/onchain/categories`
  (3 calls, cached 5–15 min) instead of N per-token calls.
- **Safety** → `token info` + `top_holders` + `holders_chart` + `liquidity_events` + `top_traders`
  (this is the long-tail moat, and it's all Analyst+).
- **Budget** → call `/key` in the ingest loop; if `current_remaining_monthly_calls` drops below a
  threshold, extend TTLs and disable non-critical enrichments.
