---
name: coindaytime
description: Work on CoinDayTime, the chat-first time-of-day analytics product in this repo. Use when changing the AI chat route, analytics engine, artifact cards, or deploying the web/API to Vercel.
---

# CoinDayTime

Chat-first time-of-day analytics for Solana tokens. The AI agent picks a typed tool; the backend
computes deterministic, cited results.

## Layout

- `web/src/app/(main)/dashboard/chat/` — chat page and `_components/{chat-shell,artifacts}.tsx`.
- `web/src/app/api/chat/route.ts` — AI SDK v7 `streamText`, OpenRouter, typed tools.
- `web/src/lib/analytics.ts` — browser-side analytics API client.
- `backend/src/services/analytics/` — `comparison`, `cross`, `strategy`, `buckets`, `stats`, `service`.
- `backend/src/routes/analytics.ts` — `/analytics/*` routes.
- `backend/src/store/*AnalyticsStore.ts` — cache and saved analyses/strategies.
- `packages/shared/src/analytics.ts` — request/result Zod schemas.

## Commands

```bash
# shared types
npm --prefix packages/shared run build

# backend
npm --prefix backend test
npm --prefix backend run typecheck
npm --prefix backend run dev   # 8080

# web
npm --prefix web run typecheck
npm --prefix web run build
npm --prefix web run audit:ui
npm --prefix web run dev       # 3000
```

## AI SDK v7 gotchas

- `convertToModelMessages(...)` is async in this setup; `await` it.
- Use `DefaultChatTransport` from `ai` with `useChat` from `@ai-sdk/react`.
- Tool schemas use `inputSchema`, not `parameters`.
- `z.record` needs two arguments in this zod version: `z.record(z.string(), z.unknown())`.
- The client must send the backend `x-api-key` header; `ensureUser()` creates and stores it.

## Determinism rules

- Never let model prose carry a number. Cards render every number from the tool result.
- Every result must keep `citations`, `confidence`, `dataQuality`, and a baseline.
- Cache keys are canonical request hashes plus `engineVersion`.
- Window completeness allows 80% of expected candles; excluded days are counted and shown.

## Deploy

Backend (root project `tail-brief-api`):

```bash
export VERCEL_TOKEN="$(grep '^VERCEL_TOKEN=' .env | cut -d= -f2-)"
npx vercel --prod --yes
```

Web (project `tail-brief-web`, root directory `web`). The root `vercel.json` overrides the web
build command, so move it aside while deploying from the repo root:

```bash
mv .vercel /tmp/vercel-backend && cp -r web/.vercel .vercel
mv vercel.json /tmp/vercel-root.json
npx vercel --prod --yes
mv /tmp/vercel-root.json vercel.json
rm -rf .vercel && mv /tmp/vercel-backend .vercel
```

Live: https://tail-brief-web.vercel.app/dashboard/chat · API: https://tail-brief-api.vercel.app
