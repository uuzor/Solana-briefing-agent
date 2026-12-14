# Startup idea — "Tail Brief": a cited long-tail briefing agent for Solana holders

Status: brainstorm / v1 — narrowed after competitive analysis (see `docs/COMPETITORS.md`).
Recommended build for the CoinGecko × Superteam Long Tail hackathon (AI Agents track).

## The one-liner
**Tokenized-equity & long-tail intelligence for Solana** — the issuer/venue/premium/safety layer
for tokenized stocks and long-tail tokens, delivered as a cited daily brief and alerts for a
holder's actual wallet. Every number links to a CoinGecko API call.

> Why the narrow version: "AI portfolio briefing" alone is already CoinStats ($13.99/mo). The
> defensible slice is personalized + cited + long-tail/RWA + Solana-native + USDC-billed — the
> intersection CoinStats (generic), RWA.xyz (analytics-only) and Cielo (alerts-only) don't occupy.

## Positioning decision: RWA-led, wallet-complete
Lead with tokenized stocks (the hook + ICP), but brief the **whole** Solana wallet (long tail,
stablecoins, RWA) because that is what users actually hold. Data supports the wedge: **xStocks 842**
and **Ondo 480** Solana-listed tokens (~1,300+ across 2 issuers, multiple issuers per underlying →
cross-issuer spread). Do **not** be RWA-only: most wallets are long-tail, and RWA.xyz already owns
pure RWA analytics. See `docs/DATA-AND-DELIVERY.md` for tested endpoints and the cache-first delivery
design (deterministic metrics + LLM prose only, every number cited).

## The problem
Crypto intelligence tools are built for BTC/ETH and the top ~500 coins. Solana users live on the
**long tail**: memecoins, tokenized stocks (xStocks, Ondo), RWAs, stablecoins. They wake up to a
red portfolio and have no fast, trustworthy answer to "what moved, why, and is any of my stuff a
rug?". Existing tools: generic market news, no wallet context; wallet apps: price notifications,
no explanation or sourcing; research: slow and manual.

## Why now
- CoinGecko's Long Tail API exposes 52M+ tokens, 360+ networks (incl. Solana), RWAs/tokenized
  stocks, **wallet balances/PnL**, news/insights, and token safety — one API, one key.
- Solana is the long-tail chain: where new tokens and tokenized equities actually launch/trade.
- Agent tooling (MCP, skills) makes a cited, tool-grounded briefing cheap to build and run.

## The product
1. User connects a Solana wallet (or pastes an address) and picks a watchlist.
2. Agent pulls **holdings + PnL** → knows what's exposed.
3. Agent pulls **news + insights + trending/movers**, filtered to the user's coins via
   `related_coin_ids`.
4. For each headline, computes the **price move since the headline** (market_chart/range) — so the
   brief says "SOL fell 3.1% *after* this headline", not just "there was news".
5. Runs a **safety pass** per holding (GT score, mint/freeze authority, top-holder concentration)
   and flags **tokenized-stock/RWA exposure**.
6. Produces a shareable brief where **every number links to the exact API call** behind it.
7. Delivers on **Telegram** (primary), email, and a web dashboard.

## Why it wins (and isn't a recipe reskin)
The reference "market agent" recipe is a single-wallet Q&A. Tail Brief is a recurring, multi-wallet,
**long-tail + RWA aware, safety-aware, delivered-on-Telegram** briefing with a public newsletter and
a paid tier. New surface: RWA/equity exposure lens, per-token safety flags, scheduled digests,
shareable public briefs, and **USDC billing on Solana**.

## How CoinGecko API drives the core (endpoint map)
- Personalize: `/onchain/wallets/{address}/balances?networks=solana`, `/onchain/wallets/{address}/pnl`
- Explain: `/news`, `/insights` (+ `related_coin_ids`), `/search/trending`, `/coins/top_gainers_losers`
- Attribute moves: `/coins/{id}/market_chart/range`, `/onchain/simple/networks/solana/token_price/…`
- Safety: `/onchain/networks/solana/tokens/{address}/info`, `/top_holders`
- Long tail discovery: `/onchain/networks/solana/trending_pools`, `/onchain/pools/megafilter`
- RWA lens: `/rwas/list`, `/rwas/{id}`, `/rwas/{id}/tickers`, `/coins/categories`
- Trust: every claim rendered from a logged tool call; no number from model memory.

## How Solana is used
- Wallet connect (read holdings/PnL) — Wallet Standard / `@solana/kit`.
- **Pay for Pro in USDC on Solana** (Solana Pay / x402) — a real on-chain payment, satisfying the
  "must use Solana" rule and giving a native monetization rail.

## Business model
- **Free**: daily brief for one watchlist, delayed.
- **Pro ~$12/mo (USDC on Solana)**: real-time alerts, multi-wallet, PnL attribution, RWA exposure,
  custom watchlists, priority.
- **B2B / white-label**: briefings for wallets, exchanges, DAOs, funds; metered API.
- Distribution: a free public "Solana long-tail daily" newsletter + shareable brief pages (SEO,
  virality). Personalization data and alert history compound into a moat.

## Hackathon MVP (≈36h left at time of writing)
Scope to "works end to end from the README": wallet connect/paste → balances + PnL → news/insights
+ movers filtered to holdings → price-move-since-headline → safety flags → cited brief UI →
shareable page → USDC "upgrade" transaction on Solana. Telegram bot if time allows. Screenshots +
README with the two required sections.

## Judge scorecard fit
Usefulness (real problem, specific user) ✓ · CoinGecko data core ✓ · Execution (end-to-end) ✓ ·
Solana integration (wallet + USDC payment) ✓ · Design & demo (Telegram + shareable brief) ✓.

## Risks
- Hackathon key expires 31 Dec → plan a paid CoinGecko plan for production.
- Hallucination/trust → strict "numbers only from API calls", visible citations.
- Competition (wallet notifications) → win on explanation + long-tail/RWA + safety + delivery.
- News quality/coverage → degrade gracefully, always show sources.

## Shortlist considered
| Idea | Track | Fit | Note |
|---|---|---|---|
| **Tail Brief** (recommended) | AI Agents | High | Matches repo name; cited, personal, long-tail |
| RWA radar (tokenized-stock analytics + alerts) | Analytics | High | Strong B2B; narrower consumer pull |
| Telegram rug-guardian (safety alerts for groups) | Trading | Med-High | Clear pain; crowded; less "startup" breadth |
| Long-tail thematic index builder | Trading | Medium | Nice, but harder to demo in 36h |
