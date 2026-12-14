# Solana Briefing Agent — repo memory

Repo for the **CoinGecko API × Superteam "Long Tail"** Solana hackathon.
Build window: **1–15 Dec 2026** (submit by **15 Dec, 23:59 UTC**). Winners 22 Dec.
Tracks: Consumer Apps · AI Agents · Trading & Financial Markets · Analytics, Data & Media.

Project direction: an AI agent that delivers a **personalized, fully-cited Solana market
briefing** covering the long tail (memecoins, tokenized stocks/RWAs, stablecoins), not just
BTC/ETH. See `docs/IDEA.md` for the product/business brainstorm.

## Environment
- Node 24.x, npm 12, Python 3, `curl`, `jq` available.
- Key: `COINGECKO_API_KEY` (Pro/Analyst plan). Keep in `.env`, never commit; commit `.env.example`.
- Pro base URL: `https://pro-api.coingecko.com/api/v3` · header `x-cg-pro-api-key: <key>`
- Keyless fallback (verified working): `https://api.coingecko.com/api/v3` and
  `https://api.geckoterminal.com/api/v2` (same onchain paths minus `/onchain`).
- SDKs: `@coingecko/coingecko-typescript` (`new Coingecko({ proAPIKey, environment: "pro" })`),
  Python `coingecko-sdk` (`Coingecko(pro_api_key=..., environment="pro")`).

## Skills installed (via `npx skills add … -g -y`)
- `~/.agents/skills/coingecko` — market-data rules, endpoint discovery, docs MCP usage.
- `~/.agents/skills/solana-dev` — Solana Kit/Anchor/wallet/testing/keychain guidance.
- Both symlinked into `~/.openhands/skills`, so OpenHands can load them.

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
- Public: `GET /health`, `GET /endpoints` (full request/response catalog), `GET /token/:address/security`,
  `GET /token/:address/exit-quote?amount=|amountUsd=`. `GET /` redirects to `/endpoints`.
- Per user: `GET /users/me`, `POST /users/rotate-key`, `GET/POST /watchlist` (`?enrich=none|price|security`),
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
- Cache: price 20s, token info 5m, pools 60s, holders 5m, wallet balances 30s, wallet PnL 5m, wallet trades 15s.
- Store: file-backed `backend/data/db.json` (atomic writes); users keyed by SHA-256 API-key hash.
- Deployed: `https://tail-brief-api.fly.dev` (Fly app `tail-brief-api`, region `sjc`, 1GB volume `briefing_data` at `/data`; one machine; FCM dry-run until the secret is set).
- Poller: `POLL_INTERVAL_MS` (30s), `ALERT_COOLDOWN_MS` (15m); FCM v1 via service account, else dry-run.
- Env: see `.env.example` (`PORT`, `FCM_SERVICE_ACCOUNT_JSON`, `FCM_PROJECT_ID`, …).

## Verify quickly
```bash
curl -s "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true" | jq .
curl -s "https://api.geckoterminal.com/api/v2/simple/networks/solana/token_price/So11111111111111111111111111111111111111112" | jq .
```
