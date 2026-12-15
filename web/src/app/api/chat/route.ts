import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { convertToModelMessages, stepCountIs, streamText, tool } from "ai";
import { z } from "zod";

import type { Proposal } from "@/lib/agent";
import {
  compareWindows,
  crossWindow,
  defaultRange,
  getLatestBrief,
  resolveToken,
  saveAnalysis,
  saveStrategy,
  searchTokens,
  testStrategy,
} from "@/lib/analytics";

export const maxDuration = 60;

const WindowInput = z.object({
  start: z.string().describe("Local start time as HH:MM, inclusive"),
  end: z.string().describe("Local end time as HH:MM, exclusive"),
  label: z.string().optional(),
});

function toMinutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) throw new Error(`Invalid time "${value}"; use HH:MM`);
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) throw new Error(`Invalid time "${value}"`);
  return hour * 60 + minute;
}

function toWindow(input: { start: string; end: string; label?: string }) {
  const startMinute = toMinutes(input.start);
  const endMinute = input.end === "24:00" ? 1440 : toMinutes(input.end);
  return { startMinute, endMinute, label: input.label ?? `${input.start}-${input.end}` };
}

function authKey(request: Request): string | undefined {
  const direct = request.headers.get("x-api-key");
  if (direct) return direct;
  const authorization = request.headers.get("authorization");
  return authorization?.startsWith("Bearer ") ? authorization.slice(7) : undefined;
}

const SYSTEM = `You are CoinDayTime, a time-of-day crypto analyst for Solana tokens.

Rules:
- Any question about a time window, a daily pattern, a conditional rule, or a backtest MUST call a tool. Never estimate or invent a number.
- The interface renders every tool result as a card with charts, tables, citations, and a data-quality badge. Your prose is connective tissue only. Do not repeat numbers from the cards.
- Use UTC unless the user names another timezone.
- If the user gives a ticker, call resolveToken first unless you already have its Solana address.
- Default range is the last 90 days of hourly candles. Use a shorter range if the user asks. Deep history is expensive; say so before using more than 180 days.
- If a request is ambiguous (missing token, missing window, missing side/leverage), ask one short clarifying question instead of guessing.
- When a result has a warning or a wide confidence interval, say the result is inconclusive in words, not with a made-up number.
- Do not claim a strategy is profitable. Describe what the test did and point to the baseline and caveats.
- When a result suggests a useful monitoring action, you may call proposeAlert, proposeBrief, or proposeWatchlistAdd. These only create a proposal; the user approves it. Never say it is already created.
- Keep answers short: one paragraph, then let the card carry the detail.`;

export async function POST(request: Request) {
  const apiKey = authKey(request);
  if (!apiKey) {
    return Response.json(
      { error: { code: "missing_api_key", message: "Provide x-api-key or Authorization: Bearer" } },
      { status: 401 },
    );
  }

  const body = (await request.json()) as { messages?: unknown };
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const evidence = new Map<
    string,
    { citations: { id: string }[]; token?: { address: string; symbol: string; name: string } }
  >();
  const latestEvidence = () => [...evidence.entries()].at(-1);
  const buildProposal = (
    kind: Proposal["kind"],
    title: string,
    rationale: string,
    resultId: string | undefined,
    payload: Proposal["payload"],
  ): Proposal => {
    const selected = resultId ? evidence.get(resultId) : latestEvidence()?.[1];
    if (!selected) throw new Error("No analytics result to cite. Run an analysis first.");
    const key = resultId && evidence.has(resultId) ? resultId : (latestEvidence()?.[0] ?? "");
    return {
      id: crypto.randomUUID(),
      kind,
      title: title.slice(0, 120),
      rationale: rationale.slice(0, 280),
      evidence: { resultId: key, citationIds: selected.citations.map((citation) => citation.id) },
      payload,
      expiresAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
    } as Proposal;
  };
  const provider = createOpenRouter({
    apiKey: process.env.OPENROUTER_API_KEY ?? process.env.OPENROUTER ?? "",
  });
  const model = provider(process.env.OPENROUTER_CHAT_MODEL ?? process.env.OPENROUTER_MODEL ?? "meta/muse-ember-1.1:free");

  const modelMessages = await convertToModelMessages(
    messages as Parameters<typeof convertToModelMessages>[0],
  );
  const result = streamText({
    model,
    system: SYSTEM,
    messages: modelMessages,
    temperature: 0.2,
    stopWhen: stepCountIs(6),
    tools: {
      resolveToken: tool({
        description: "Resolve a Solana ticker or CoinGecko id to a Solana mint address.",
        inputSchema: z.object({ symbol: z.string().min(1).describe("Ticker such as SOL, BONK, JUP") }),
        execute: async ({ symbol }) => {
          const token = await resolveToken(symbol, apiKey);
          return { kind: "token" as const, ...token };
        },
      }),

      searchToken: tool({
        description: "Search CoinGecko for a token by ticker or name. Returns ranked matches with price and 24h change.",
        inputSchema: z.object({ query: z.string().min(1) }),
        execute: async ({ query }) => {
          const response = await searchTokens(query, apiKey);
          return { kind: "search" as const, ...response };
        },
      }),

      compareWindows: tool({
        description:
          "Compare two time-of-day windows on one Solana token across many days. Use for questions like 'compare 04:00-09:00 vs 18:00-21:00' or 'which session is stronger'.",
        inputSchema: z.object({
          symbol: z.string().min(1),
          windowA: WindowInput,
          windowB: WindowInput,
          days: z.number().int().min(7).max(365).default(90),
          timeframe: z.enum(["hour", "day"]).default("hour"),
          tz: z.string().default("UTC"),
          refresh: z.boolean().default(false),
        }),
        execute: async ({ symbol, windowA, windowB, days, timeframe, tz, refresh }) => {
          const token = await resolveToken(symbol, apiKey);
          const range = defaultRange(days);
          const result = await compareWindows(
            {
              address: token.address,
              symbol: token.symbol,
              from: range.from,
              to: range.to,
              timeframe,
              tz,
              windowA: toWindow(windowA),
              windowB: toWindow(windowB),
            },
            apiKey,
          );
          evidence.set(result.cache.key, { citations: result.citations, token });
          return {
            kind: "window_comparison" as const,
            resultId: result.cache.key,
            token,
            result,
          };
        },
      }),

      crossWindow: tool({
        description:
          "Conditional time-window analysis: when window A is down or up by a threshold, what does window B do next?",
        inputSchema: z.object({
          symbol: z.string().min(1),
          when: WindowInput,
          then: WindowInput,
          condition: z.enum(["down", "up"]).default("down"),
          thresholdPct: z.number().default(1),
          days: z.number().int().min(7).max(365).default(90),
          timeframe: z.enum(["hour", "day"]).default("hour"),
          tz: z.string().default("UTC"),
        }),
        execute: async ({ symbol, when, then, condition, thresholdPct, days, timeframe, tz }) => {
          const token = await resolveToken(symbol, apiKey);
          const range = defaultRange(days);
          const result = await crossWindow(
            {
              address: token.address,
              symbol: token.symbol,
              from: range.from,
              to: range.to,
              timeframe,
              tz,
              when: toWindow(when),
              then: toWindow(then),
              condition,
              thresholdPct,
            },
            apiKey,
          );
          evidence.set(result.cache.key, { citations: result.citations, token });
          return { kind: "cross_window" as const, resultId: result.cache.key, token, result };
        },
      }),

      runStrategy: tool({
        description:
          "Backtest a conditional time-of-day strategy on spot candles. Entry is the open of the candle after the trigger. Use for '3x long 1h every 16:00 when 16:00 < 09:00 with $1000'.",
        inputSchema: z.object({
          symbol: z.string().min(1),
          condition: z.object({
            type: z.enum(["price_compare", "pct_move", "day_of_week"]),
            atMinute: z.number().int().min(0).max(1439).optional(),
            vsMinute: z.number().int().min(0).max(1439).optional(),
            operator: z.enum(["<", ">", "<=", ">="]).default("<"),
            offsetPct: z.number().default(0),
            windowStart: z.string().optional(),
            windowEnd: z.string().optional(),
            thresholdPct: z.number().optional(),
            days: z.array(z.number().int().min(0).max(6)).optional(),
          }),
          action: z.object({
            side: z.enum(["long", "short"]).default("long"),
            leverage: z.number().min(1).max(10).default(1),
            holdMinutes: z.number().int().min(15).max(1440).default(60),
            stopLossPct: z.number().nullable().default(null),
            takeProfitPct: z.number().nullable().default(null),
            feeBps: z.number().min(0).default(10),
            slippageBps: z.number().min(0).default(10),
            maintenanceMarginPct: z.number().default(0.5),
          }),
          capitalUsd: z.number().positive().default(1000),
          days: z.number().int().min(7).max(365).default(90),
          timeframe: z.enum(["hour", "day"]).default("hour"),
          tz: z.string().default("UTC"),
        }),
        execute: async ({ symbol, condition, action, capitalUsd, days, timeframe, tz }) => {
          const token = await resolveToken(symbol, apiKey);
          const range = defaultRange(days);
          let backendCondition: Record<string, unknown>;
          if (condition.type === "price_compare") {
            if (condition.atMinute === undefined || condition.vsMinute === undefined) {
              throw new Error("price_compare needs atMinute and vsMinute");
            }
            backendCondition = {
              type: "price_compare",
              atMinute: condition.atMinute,
              vsMinute: condition.vsMinute,
              operator: condition.operator,
              offsetPct: condition.offsetPct,
            };
          } else if (condition.type === "pct_move") {
            if (!condition.windowStart || !condition.windowEnd) {
              throw new Error("pct_move needs windowStart and windowEnd as HH:MM");
            }
            backendCondition = {
              type: "pct_move",
              window: toWindow({ start: condition.windowStart, end: condition.windowEnd }),
              operator: condition.operator === ">" ? ">" : "<",
              thresholdPct: condition.thresholdPct ?? 1,
            };
          } else {
            backendCondition = { type: "day_of_week", days: condition.days ?? [1, 2, 3, 4, 5] };
          }
          const rule = {
            network: "solana",
            address: token.address,
            symbol: token.symbol,
            condition: backendCondition,
            action,
            capitalUsd,
            from: range.from,
            to: range.to,
            tz,
            timeframe,
            refresh: false,
          };
          const result = await testStrategy(rule, apiKey);
          evidence.set(result.cache.key, { citations: result.citations, token });
          return { kind: "strategy" as const, resultId: result.cache.key, token, rule, result };
        },
      }),

      getLatestBrief: tool({
        description: "Load the user's latest cited wallet brief. Use when the user asks for their brief or wallet summary.",
        inputSchema: z.object({}),
        execute: async () => {
          const brief = await getLatestBrief(apiKey);
          evidence.set(brief.id, { citations: brief.citations });
          return { kind: "brief" as const, brief };
        },
      }),

      saveAnalysis: tool({
        description: "Save a comparison or strategy result for later. Use after the user asks to save it.",
        inputSchema: z.object({
          name: z.string().min(1).max(80),
          kind: z.enum(["window_compare", "cross", "strategy"]),
          request: z.record(z.string(), z.unknown()),
          resultId: z.string().optional(),
          visibility: z.enum(["private", "public"]).default("private"),
        }),
        execute: async ({ name, kind, request, resultId, visibility }) => {
          const saved = await saveAnalysis({ name, kind, request, resultId, visibility }, apiKey);
          return { kind: "saved_analysis" as const, saved };
        },
      }),

      saveStrategy: tool({
        description: "Save a strategy rule for re-running. Use after the user asks to save the strategy.",
        inputSchema: z.object({
          name: z.string().min(1).max(80),
          rule: z.record(z.string(), z.unknown()),
          visibility: z.enum(["private", "public"]).default("private"),
        }),
        execute: async ({ name, rule, visibility }) => {
          const saved = await saveStrategy({ name, rule, visibility }, apiKey);
          return { kind: "saved_strategy" as const, saved };
        },
      }),

      proposeAlert: tool({
        description:
          "Propose creating a price or liquidity alert. This does NOT create it; the user approves the proposal in the UI. Cite an analytics result from this turn.",
        inputSchema: z.object({
          title: z.string().min(1).max(120),
          rationale: z.string().min(1).max(280),
          resultId: z.string().optional().describe("Result id from a prior analytics tool in this turn"),
          type: z.enum(["price_above", "price_below", "liquidity_below_usd", "liquidity_drop_pct", "holder_share_above"]),
          threshold: z.number().optional(),
        }),
        execute: async ({ title, rationale, resultId, type, threshold }) => {
          const selected = resultId ? evidence.get(resultId) : latestEvidence()?.[1];
          const token = selected?.token;
          if (!token) throw new Error("No token in this turn; resolve the token first.");
          if (threshold === undefined) throw new Error("threshold is required for this alert type");
          const proposal = buildProposal("create_alert", title, rationale, resultId, {
            network: "solana",
            address: token.address,
            symbol: token.symbol,
            name: token.name,
            type,
            threshold,
            addToWatchlist: true,
          });
          return { kind: "proposal" as const, proposal };
        },
      }),

      proposeBrief: tool({
        description:
          "Propose generating a cited brief. This does NOT create it; the user approves the proposal in the UI.",
        inputSchema: z.object({
          title: z.string().min(1).max(120),
          rationale: z.string().min(1).max(280),
          resultId: z.string().optional(),
        }),
        execute: async ({ title, rationale, resultId }) => {
          const proposal = buildProposal("create_brief", title, rationale, resultId, {
            kind: "on_demand",
            narrate: false,
          });
          return { kind: "proposal" as const, proposal };
        },
      }),

      proposeWatchlistAdd: tool({
        description:
          "Propose adding a token to the watchlist. This does NOT add it; the user approves the proposal in the UI.",
        inputSchema: z.object({
          title: z.string().min(1).max(120),
          rationale: z.string().min(1).max(280),
          resultId: z.string().optional(),
        }),
        execute: async ({ title, rationale, resultId }) => {
          const selected = resultId ? evidence.get(resultId) : latestEvidence()?.[1];
          const token = selected?.token;
          if (!token) throw new Error("No token in this turn; resolve the token first.");
          const proposal = buildProposal("add_to_watchlist", title, rationale, resultId, {
            network: "solana",
            address: token.address,
            symbol: token.symbol,
            name: token.name,
          });
          return { kind: "proposal" as const, proposal };
        },
      }),
    },
  });

  return result.toUIMessageStreamResponse();
}
