# Tail Brief web

Next.js dashboard for **Tail Brief**, a personalized, fully cited long-tail and RWA crypto briefing for a Solana wallet. Built for the CoinGecko × Superteam “Long Tail” hackathon, AI Agents track.

## Routes

| Route | Purpose |
| --- | --- |
| `/dashboard/default` | Overview, token search entry point, product model |
| `/dashboard/search` | CoinGecko token search with price, 24h move, market cap |
| `/dashboard/watchlist` | Add/remove Solana tokens, live price enrichment |
| `/dashboard/briefs` | Latest cited brief, section metrics, source links, AI narration |
| `/dashboard/alerts` | Alert surface |
| `/dashboard/settings` | Account and billing surface |

## Data flow

`src/lib/tailbrief.ts` calls the Express API at `NEXT_PUBLIC_API_URL`. The browser keeps a demo user key in `localStorage`; the CoinGecko key stays server-side.

`src/app/api/briefs/[id]/narrate/route.ts` is the AI BFF. It loads the brief from the API, calls OpenRouter, rejects prose containing digits, checks every `metricId`, then persists through `PATCH /briefs/:id/narrative`. The deterministic summary remains the fallback.

## Run

```bash
npm install
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8080
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build

```bash
npm run build
```

## Credits

The dashboard began from the **Panelo** Base UI template (MIT), which in turn forked [next-shadcn-admin-dashboard](https://github.com/arhamkhnz/next-shadcn-admin-dashboard). UI primitives come from [shadcn/ui](https://github.com/shadcn-ui/ui). See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Data by CoinGecko API.
