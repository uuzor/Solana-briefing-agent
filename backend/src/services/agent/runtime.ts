import crypto from 'node:crypto';
import {
  AgentRunSchema,
  AgentUISchema,
  AlertProposalPayloadSchema,
  ProposalSchema,
  StartAgentRunSchema,
  StrategyRuleSchema,
  WatchlistProposalPayloadSchema,
  type AgentRun,
  type AgentStep,
  type AgentUI,
  type AgentUINode,
  type Citation,
  type Proposal,
  type StartAgentRun,
  type TimeWindow,
  type WindowComparisonRequest,
  type CrossWindowRequest,
} from '@tail-brief/shared';
import { config } from '../../config';
import type { AppContext } from '../../context';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { compareWindows } from '../analytics/comparison';
import { crossWindow } from '../analytics/cross';
import { runCached } from '../analytics/service';
import { runStrategy } from '../analytics/strategy';
import { resolveCoinAddress, searchCoins } from '../search';

interface Evidence {
  resultId: string;
  citations: Citation[];
  token?: { address: string; symbol: string; name: string };
  result: unknown;
  cached: boolean;
}

interface ToolResult {
  ok: boolean;
  data?: unknown;
  error?: string;
  evidence?: Evidence;
}

interface OpenRouterToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: OpenRouterToolCall[];
  tool_call_id?: string;
}

interface OpenRouterResponse {
  choices?: Array<{ message?: OpenRouterMessage }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  error?: { message?: string };
}

const SYSTEM = `You are CoinDayTime, an autonomous time-of-day crypto analyst for Solana tokens.

Rules:
- Any question about a time window, daily pattern, conditional rule, or backtest MUST call a tool. Never estimate or invent a number.
- Your prose is connective tissue only. The UI cards carry every number, citation, confidence range, and data-quality badge. Do not repeat numbers in prose.
- Use UTC unless the user names another timezone.
- If the user gives a ticker, call resolve_token before analytics unless a prior tool already returned its address.
- Default range is the last 90 days of hourly candles. Deep history is expensive; say so before using more than 180 days.
- When a result has a warning or wide confidence interval, say the result is inconclusive in words.
- Do not claim a strategy is profitable. Describe what the test did and point to the baseline and caveats.
- You may PROPOSE one of exactly three actions: create_alert, create_brief, add_to_watchlist. Proposals never mutate state. The user approves them in the UI.
- Every proposal must cite a result_id returned by a tool in this run.
- Keep prose short: one paragraph.`;

function minutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) throw new Error(`Invalid time "${value}"; use HH:MM`);
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) throw new Error(`Invalid time "${value}"`);
  return hour * 60 + minute;
}

function windowOf(input: { start: string; end: string; label?: string }): TimeWindow {
  return {
    startMinute: minutes(input.start),
    endMinute: input.end === '24:00' ? 1440 : minutes(input.end),
    label: input.label ?? `${input.start}-${input.end}`,
  };
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function lastToken(evidence: Evidence[]): Evidence | undefined {
  return [...evidence].reverse().find((item) => item.token);
}

function proposalHash(proposal: Proposal): string {
  return crypto
    .createHash('sha256')
    .update(`${proposal.kind}:${JSON.stringify(proposal.payload)}`)
    .digest('hex');
}

const tools = [
  {
    type: 'function' as const,
    function: {
      name: 'resolve_token',
      description: 'Resolve a Solana ticker or CoinGecko id to a Solana mint address.',
      parameters: {
        type: 'object',
        properties: { symbol: { type: 'string', description: 'Ticker such as SOL, BONK, JUP' } },
        required: ['symbol'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'search_token',
      description: 'Search CoinGecko for a token by ticker or name. Returns ranked matches with price and 24h change.',
      parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'compare_windows',
      description:
        'Compare two time-of-day windows on one Solana token across many days. Use for "compare 04:00-09:00 vs 18:00-21:00" or "which session is stronger".',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string' },
          windowA: { type: 'object', properties: { start: { type: 'string' }, end: { type: 'string' }, label: { type: 'string' } }, required: ['start', 'end'] },
          windowB: { type: 'object', properties: { start: { type: 'string' }, end: { type: 'string' }, label: { type: 'string' } }, required: ['start', 'end'] },
          days: { type: 'number', default: 90 },
          timeframe: { type: 'string', enum: ['hour', 'day'], default: 'hour' },
          tz: { type: 'string', default: 'UTC' },
          refresh: { type: 'boolean', default: false },
        },
        required: ['symbol', 'windowA', 'windowB'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'cross_window',
      description: 'Conditional time-window analysis: when window A is down or up by a threshold, what does window B do next?',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string' },
          when: { type: 'object', properties: { start: { type: 'string' }, end: { type: 'string' }, label: { type: 'string' } }, required: ['start', 'end'] },
          then: { type: 'object', properties: { start: { type: 'string' }, end: { type: 'string' }, label: { type: 'string' } }, required: ['start', 'end'] },
          condition: { type: 'string', enum: ['down', 'up'], default: 'down' },
          thresholdPct: { type: 'number', default: 1 },
          days: { type: 'number', default: 90 },
          timeframe: { type: 'string', enum: ['hour', 'day'], default: 'hour' },
          tz: { type: 'string', default: 'UTC' },
        },
        required: ['symbol', 'when', 'then'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'run_strategy',
      description:
        'Backtest a conditional time-of-day strategy on spot candles. Entry is the open of the candle after the trigger. Use for "3x long 1h every 16:00 when 16:00 < 09:00 with $1000".',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string' },
          condition: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['price_compare', 'pct_move', 'day_of_week'] },
              atMinute: { type: 'number' },
              vsMinute: { type: 'number' },
              operator: { type: 'string', enum: ['<', '>', '<=', '>='], default: '<' },
              offsetPct: { type: 'number', default: 0 },
              windowStart: { type: 'string' },
              windowEnd: { type: 'string' },
              thresholdPct: { type: 'number' },
              days: { type: 'array', items: { type: 'number' } },
            },
            required: ['type'],
          },
          action: {
            type: 'object',
            properties: {
              side: { type: 'string', enum: ['long', 'short'], default: 'long' },
              leverage: { type: 'number', default: 1 },
              holdMinutes: { type: 'number', default: 60 },
              stopLossPct: { type: ['number', 'null'] },
              takeProfitPct: { type: ['number', 'null'] },
              feeBps: { type: 'number', default: 10 },
              slippageBps: { type: 'number', default: 10 },
              maintenanceMarginPct: { type: 'number', default: 0.5 },
            },
          },
          capitalUsd: { type: 'number', default: 1000 },
          days: { type: 'number', default: 90 },
          timeframe: { type: 'string', enum: ['hour', 'day'], default: 'hour' },
          tz: { type: 'string', default: 'UTC' },
        },
        required: ['symbol', 'condition'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'get_latest_brief',
      description: "Load the user's latest cited wallet brief.",
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'propose_alert',
      description: 'Propose creating an alert. This does not create it; the user approves it in the UI.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          rationale: { type: 'string' },
          resultId: { type: 'string', description: 'A result id returned by an analytics tool in this run.' },
          type: { type: 'string', enum: ['price_above', 'price_below', 'liquidity_below_usd', 'liquidity_drop_pct', 'holder_share_above'] },
          threshold: { type: 'number' },
        },
        required: ['title', 'rationale', 'type'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'propose_brief',
      description: 'Propose generating a cited brief. This does not create it; the user approves it in the UI.',
      parameters: {
        type: 'object',
        properties: { title: { type: 'string' }, rationale: { type: 'string' }, resultId: { type: 'string' } },
        required: ['title', 'rationale'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'propose_watchlist_add',
      description: 'Propose adding a token to the watchlist. This does not add it; the user approves it in the UI.',
      parameters: {
        type: 'object',
        properties: { title: { type: 'string' }, rationale: { type: 'string' }, resultId: { type: 'string' }, symbol: { type: 'string' } },
        required: ['title', 'rationale'],
      },
    },
  },
];

async function callOpenRouter(
  messages: OpenRouterMessage[],
): Promise<{ message: OpenRouterMessage; usage: OpenRouterResponse['usage'] }> {
  if (!config.openrouterApiKey) {
    throw new AppError(503, 'Agent is not configured: OPENROUTER is missing', 'agent_unconfigured');
  }
  const response = await fetch(`${config.openrouterBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.openrouterApiKey}`,
      'content-type': 'application/json',
      'HTTP-Referer': 'https://tail-brief-web.vercel.app',
      'X-Title': 'CoinDayTime',
    },
    body: JSON.stringify({
      model: config.openrouterModel,
      messages,
      tools,
      tool_choice: 'auto',
      temperature: 0.2,
    }),
  });
  const body = (await response.json()) as OpenRouterResponse;
  if (!response.ok || body.error) {
    throw new AppError(502, body.error?.message ?? `OpenRouter failed (${response.status})`, 'agent_model_error');
  }
  const message = body.choices?.[0]?.message;
  if (!message) throw new AppError(502, 'OpenRouter returned no message', 'agent_model_error');
  return { message, usage: body.usage };
}

async function executeTool(
  ctx: AppContext,
  userId: string,
  name: string,
  args: Record<string, unknown>,
  evidence: Evidence[],
  proposals: Proposal[],
): Promise<ToolResult> {
  try {
    if (name === 'resolve_token') {
      return { ok: true, data: await resolveCoinAddress(ctx.cg, { symbol: String(args.symbol ?? '') }) };
    }
    if (name === 'search_token') {
      return { ok: true, data: await searchCoins(ctx.cg, { q: String(args.query ?? '') }) };
    }
    if (name === 'get_latest_brief') {
      const brief = await ctx.briefs.getLatestBrief(userId);
      if (!brief) return { ok: false, error: 'No briefs yet' };
      const item: Evidence = { resultId: brief.id, citations: brief.citations, result: brief, cached: false };
      evidence.push(item);
      return { ok: true, data: brief, evidence: item };
    }
    if (name === 'compare_windows') {
      const token = await resolveCoinAddress(ctx.cg, { symbol: String(args.symbol ?? '') });
      const days = Number(args.days ?? 90);
      const request = {
        network: 'solana',
        address: token.address,
        symbol: token.symbol,
        from: isoDaysAgo(days),
        to: new Date().toISOString(),
        timeframe: (args.timeframe as 'hour' | 'day') ?? 'hour',
        tz: String(args.tz ?? 'UTC'),
        windowA: windowOf(args.windowA as { start: string; end: string; label?: string }),
        windowB: windowOf(args.windowB as { start: string; end: string; label?: string }),
        refresh: Boolean(args.refresh),
      } as WindowComparisonRequest;
      const run = await runCached(ctx, userId, 'window_compare', request, (cache) =>
        compareWindows(ctx, request, cache),
      );
      const item: Evidence = {
        resultId: run.resultId,
        citations: run.result.citations,
        token,
        result: run.result,
        cached: run.result.cache.state === 'hit',
      };
      evidence.push(item);
      return { ok: true, data: { resultId: run.resultId, result: run.result }, evidence: item };
    }
    if (name === 'cross_window') {
      const token = await resolveCoinAddress(ctx.cg, { symbol: String(args.symbol ?? '') });
      const days = Number(args.days ?? 90);
      const request = {
        network: 'solana',
        address: token.address,
        symbol: token.symbol,
        from: isoDaysAgo(days),
        to: new Date().toISOString(),
        timeframe: (args.timeframe as 'hour' | 'day') ?? 'hour',
        tz: String(args.tz ?? 'UTC'),
        when: windowOf(args.when as { start: string; end: string; label?: string }),
        then: windowOf(args.then as { start: string; end: string; label?: string }),
        condition: (args.condition as 'down' | 'up') ?? 'down',
        thresholdPct: Number(args.thresholdPct ?? 1),
        refresh: false,
      } as CrossWindowRequest;
      const run = await runCached(ctx, userId, 'cross', request, (cache) => crossWindow(ctx, request, cache));
      const item: Evidence = {
        resultId: run.resultId,
        citations: run.result.citations,
        token,
        result: run.result,
        cached: run.result.cache.state === 'hit',
      };
      evidence.push(item);
      return { ok: true, data: { resultId: run.resultId, result: run.result }, evidence: item };
    }
    if (name === 'run_strategy') {
      const token = await resolveCoinAddress(ctx.cg, { symbol: String(args.symbol ?? '') });
      const condition = args.condition as Record<string, unknown>;
      let backendCondition: Record<string, unknown>;
      if (condition.type === 'price_compare') {
        backendCondition = {
          type: 'price_compare',
          atMinute: Number(condition.atMinute),
          vsMinute: Number(condition.vsMinute),
          operator: condition.operator ?? '<',
          offsetPct: Number(condition.offsetPct ?? 0),
        };
      } else if (condition.type === 'pct_move') {
        backendCondition = {
          type: 'pct_move',
          window: windowOf({
            start: String(condition.windowStart ?? ''),
            end: String(condition.windowEnd ?? ''),
          }),
          operator: condition.operator === '>' ? '>' : '<',
          thresholdPct: Number(condition.thresholdPct ?? 1),
        };
      } else {
        backendCondition = { type: 'day_of_week', days: (condition.days as number[]) ?? [1, 2, 3, 4, 5] };
      }
      const days = Number(args.days ?? 90);
      const rule = StrategyRuleSchema.parse({
        network: 'solana',
        address: token.address,
        symbol: token.symbol,
        condition: backendCondition,
        action: args.action ?? {},
        capitalUsd: Number(args.capitalUsd ?? 1000),
        from: isoDaysAgo(days),
        to: new Date().toISOString(),
        tz: String(args.tz ?? 'UTC'),
        timeframe: (args.timeframe as 'hour' | 'day') ?? 'hour',
        refresh: false,
      });
      const run = await runCached(ctx, userId, 'strategy', rule, (cache) => runStrategy(ctx, rule, cache));
      const item: Evidence = {
        resultId: run.resultId,
        citations: run.result.citations,
        token,
        result: run.result,
        cached: run.result.cache.state === 'hit',
      };
      evidence.push(item);
      return { ok: true, data: { resultId: run.resultId, result: run.result }, evidence: item };
    }

    const latest = lastToken(evidence);
    const selected =
      (args.resultId ? evidence.find((item) => item.resultId === String(args.resultId)) : undefined) ??
      [...evidence].reverse().find((item) => item.citations.length > 0);
    if (!selected) return { ok: false, error: 'No analytics result to cite. Run an analysis first.' };

    if (name === 'propose_alert') {
      const token =
        latest?.token ?? (args.symbol ? await resolveCoinAddress(ctx.cg, { symbol: String(args.symbol) }) : undefined);
      if (!token) return { ok: false, error: 'No token in this run; resolve the token first.' };
      const payload = AlertProposalPayloadSchema.parse({
        network: 'solana',
        address: token.address,
        symbol: token.symbol,
        name: token.name,
        type: args.type,
        threshold: args.threshold === undefined ? undefined : Number(args.threshold),
        addToWatchlist: true,
      });
      const proposal = ProposalSchema.parse({
        id: crypto.randomUUID(),
        kind: 'create_alert',
        title: String(args.title).slice(0, 120),
        rationale: String(args.rationale).slice(0, 280),
        evidence: { resultId: selected.resultId, citationIds: selected.citations.map((citation) => citation.id) },
        payload,
        expiresAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      });
      if (!proposals.some((item) => proposalHash(item) === proposalHash(proposal))) proposals.push(proposal);
      return { ok: true, data: proposal };
    }
    if (name === 'propose_brief') {
      const proposal = ProposalSchema.parse({
        id: crypto.randomUUID(),
        kind: 'create_brief',
        title: String(args.title).slice(0, 120),
        rationale: String(args.rationale).slice(0, 280),
        evidence: { resultId: selected.resultId, citationIds: selected.citations.map((citation) => citation.id) },
        payload: { kind: 'on_demand', narrate: false },
        expiresAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      });
      if (!proposals.some((item) => proposalHash(item) === proposalHash(proposal))) proposals.push(proposal);
      return { ok: true, data: proposal };
    }
    if (name === 'propose_watchlist_add') {
      const token =
        latest?.token ?? (args.symbol ? await resolveCoinAddress(ctx.cg, { symbol: String(args.symbol) }) : undefined);
      if (!token) return { ok: false, error: 'No token in this run; resolve the token first.' };
      const payload = WatchlistProposalPayloadSchema.parse({
        network: 'solana',
        address: token.address,
        symbol: token.symbol,
        name: token.name,
      });
      const proposal = ProposalSchema.parse({
        id: crypto.randomUUID(),
        kind: 'add_to_watchlist',
        title: String(args.title).slice(0, 120),
        rationale: String(args.rationale).slice(0, 280),
        evidence: { resultId: selected.resultId, citationIds: selected.citations.map((citation) => citation.id) },
        payload,
        expiresAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      });
      if (!proposals.some((item) => proposalHash(item) === proposalHash(proposal))) proposals.push(proposal);
      return { ok: true, data: proposal };
    }
    return { ok: false, error: `Unknown tool ${name}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function artifactKind(tool: string): 'window_comparison' | 'cross_window' | 'strategy' | 'brief' | null {
  if (tool === 'compare_windows') return 'window_comparison';
  if (tool === 'cross_window') return 'cross_window';
  if (tool === 'run_strategy') return 'strategy';
  if (tool === 'get_latest_brief') return 'brief';
  return null;
}

function buildUI(
  prose: string,
  evidence: Evidence[],
  proposals: Proposal[],
  steps: AgentStep[],
  cached: number,
): AgentUI {
  const nodes: AgentUINode[] = [];
  const seen = new Set<string>();
  for (const step of steps) {
    const kind = artifactKind(step.name);
    const item = step.resultId ? evidence.find((entry) => entry.resultId === step.resultId) : undefined;
    if (!kind || !item || seen.has(item.resultId)) continue;
    seen.add(item.resultId);
    nodes.push({ type: 'artifact', kind, resultId: item.resultId, result: item.result });
  }
  if (prose) nodes.push({ type: 'text', text: prose });
  for (const proposal of proposals) nodes.push({ type: 'proposal', proposal });
  nodes.push({
    type: 'trace',
    tools: steps.filter((step) => step.type === 'tool').map((step) => step.name),
    cached,
  });
  return AgentUISchema.parse({ version: 'coindaytime.ui.v1', nodes });
}

export async function runAgent(ctx: AppContext, userId: string, input: StartAgentRun): Promise<AgentRun> {
  const parsed = StartAgentRunSchema.parse(input);
  const now = new Date().toISOString();
  const run: AgentRun = AgentRunSchema.parse({
    id: crypto.randomUUID(),
    userId,
    prompt: parsed.prompt,
    status: 'running',
    prose: '',
    ui: { version: 'coindaytime.ui.v1', nodes: [] },
    proposals: [],
    steps: [],
    citations: [],
    toolCalls: 0,
    cached: 0,
    inputTokens: null,
    outputTokens: null,
    costUsd: null,
    error: null,
    createdAt: now,
    updatedAt: now,
  });
  await ctx.analytics.saveAgentRun(run);

  const evidence: Evidence[] = [];
  const proposals: Proposal[] = [];
  const steps: AgentStep[] = [];
  let inputTokens = 0;
  let outputTokens = 0;
  let toolCalls = 0;

  const messages: OpenRouterMessage[] = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: parsed.prompt },
  ];

  try {
    for (let step = 0; step < config.agentMaxSteps; step += 1) {
      const response = await callOpenRouter(messages);
      inputTokens += response.usage?.prompt_tokens ?? 0;
      outputTokens += response.usage?.completion_tokens ?? 0;
      const message = response.message;
      messages.push({ role: 'assistant', content: message.content ?? null, tool_calls: message.tool_calls });

      if (!message.tool_calls?.length) {
        const prose = (message.content ?? '').trim();
        const citations = evidence.flatMap((item) => item.citations);
        const finished: AgentRun = {
          ...run,
          status: 'succeeded',
          prose,
          ui: buildUI(prose, evidence, proposals, steps, evidence.filter((item) => item.cached).length),
          proposals,
          steps,
          citations,
          toolCalls,
          cached: evidence.filter((item) => item.cached).length,
          inputTokens,
          outputTokens,
          updatedAt: new Date().toISOString(),
        };
        await ctx.analytics.saveAgentRun(finished);
        return finished;
      }

      for (const call of message.tool_calls) {
        toolCalls += 1;
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
        } catch {
          args = {};
        }
        const result = await executeTool(ctx, userId, call.function.name, args, evidence, proposals);
        steps.push({
          at: new Date().toISOString(),
          type: 'tool',
          name: call.function.name,
          args,
          ok: result.ok,
          resultId: result.evidence?.resultId,
          summary: result.ok ? summarize(result.data) : result.error,
        });
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify(result.ok ? result.data : { error: result.error }),
        });
      }
    }

    const prose = 'I reached the tool-step limit before finishing. Ask a narrower question or run the analysis again.';
    const finished: AgentRun = {
      ...run,
      status: 'succeeded',
      prose,
      ui: buildUI(prose, evidence, proposals, steps, evidence.filter((item) => item.cached).length),
      proposals,
      steps,
      citations: evidence.flatMap((item) => item.citations),
      toolCalls,
      cached: evidence.filter((item) => item.cached).length,
      inputTokens,
      outputTokens,
      updatedAt: new Date().toISOString(),
    };
    await ctx.analytics.saveAgentRun(finished);
    return finished;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn('agent.run_failed', { error: message });
    const failed: AgentRun = {
      ...run,
      status: 'failed',
      error: message.slice(0, 2000),
      steps,
      proposals,
      citations: evidence.flatMap((item) => item.citations),
      toolCalls,
      inputTokens,
      outputTokens,
      updatedAt: new Date().toISOString(),
    };
    await ctx.analytics.saveAgentRun(failed);
    if (err instanceof AppError) throw err;
    throw new AppError(502, message, 'agent_run_failed');
  }
}

function summarize(data: unknown): string {
  if (!data || typeof data !== 'object') return String(data).slice(0, 200);
  const value = data as Record<string, unknown>;
  if (typeof value.resultId === 'string') return `result ${value.resultId.slice(0, 10)}`;
  if (typeof value.symbol === 'string') return `${value.symbol} resolved`;
  if (typeof value.count === 'number') return `${value.count} matches`;
  if (typeof value.id === 'string') return `brief ${value.id.slice(0, 8)}`;
  if (typeof value.kind === 'string') return String(value.kind);
  return 'ok';
}
