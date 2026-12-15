import type { Brief, SearchResponse } from "./tailbrief";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://tail-brief-api.vercel.app";

export type AnalyticsCache = {
  state: "hit" | "miss" | "replaced";
  cachedAt: string | null;
  key: string;
};

export type Confidence = {
  n: number;
  method: "bootstrap" | "t";
  ciLowPct: number;
  ciHighPct: number;
  level: number;
};

export type DataQuality = {
  timeframe: string;
  candles: number;
  expectedCandles: number;
  coveragePct: number;
  firstCandle: string | null;
  lastCandle: string | null;
  excludedDays: number;
  warning: string | null;
};

export type Citation = {
  id: string;
  endpoint: string;
  params: Record<string, string | number | boolean | null>;
  fetchedAt: string;
  sourceUrl?: string;
};

export type WindowStats = {
  label: string;
  days: number;
  meanReturnPct: number;
  medianReturnPct: number;
  stdevPct: number;
  meanRangePct: number;
  meanVolumeUsd: number;
  upDayRatePct: number;
  consistencyScorePct: number;
};

export type WindowComparisonResult = {
  engineVersion: string;
  cache: AnalyticsCache;
  request: {
    address: string;
    symbol?: string;
    from: string;
    to: string;
    timeframe: string;
    tz: string;
    windowA: { startMinute: number; endMinute: number; label?: string };
    windowB: { startMinute: number; endMinute: number; label?: string };
  };
  a: WindowStats;
  b: WindowStats;
  deltaPct: number;
  daily: {
    date: string;
    aReturnPct: number | null;
    bReturnPct: number | null;
    deltaPct: number | null;
    aVolumeUsd: number;
    bVolumeUsd: number;
  }[];
  distribution: { bucket: string; a: number; b: number }[];
  confidence: Confidence;
  baseline: {
    buyHoldReturnPct: number;
    randomWindowMeanPct: number;
    randomWindowP05Pct: number;
    randomWindowP95Pct: number;
  };
  dataQuality: DataQuality;
  citations: Citation[];
  attribution: string;
  asOf: string;
};

export type CrossWindowResult = {
  engineVersion: string;
  cache: AnalyticsCache;
  request: {
    address: string;
    symbol?: string;
    from: string;
    to: string;
    tz: string;
    when: { startMinute: number; endMinute: number; label?: string };
    then: { startMinute: number; endMinute: number; label?: string };
    condition: "down" | "up";
    thresholdPct: number;
  };
  n: number;
  meanThenReturnPct: number;
  medianThenReturnPct: number;
  upRatePct: number;
  confidence: Confidence;
  daily: { date: string; whenReturnPct: number; thenReturnPct: number }[];
  dataQuality: DataQuality;
  citations: Citation[];
  attribution: string;
  asOf: string;
};

export type StrategyTrade = {
  entryAt: string;
  exitAt: string;
  side: string;
  entryPrice: number;
  exitPrice: number;
  pnlUsd: number;
  pnlPct: number;
  exitReason: "hold" | "stop" | "target" | "liquidation" | "end";
  equityAfterUsd: number;
};

export type StrategySummary = {
  trades: number;
  winRatePct: number;
  finalEquityUsd: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
  liquidations: number;
  profitFactor: number | null;
};

export type StrategyResult = {
  engineVersion: string;
  cache: AnalyticsCache;
  rule: {
    address: string;
    symbol?: string;
    from: string;
    to: string;
    capitalUsd: number;
    condition: Record<string, unknown>;
    action: Record<string, unknown>;
  };
  trades: StrategyTrade[];
  equityCurve: { t: string; equityUsd: number }[];
  summary: StrategySummary;
  baselines: { buyHoldUsd: number; randomEntryMeanUsd: number; randomEntryP95Usd: number };
  split?: { train: StrategySummary; test: StrategySummary };
  confidence: Confidence;
  dataQuality: DataQuality;
  caveats: string[];
  citations: Citation[];
  attribution: string;
  asOf: string;
};

export type SavedAnalysis = {
  id: string;
  name: string;
  kind: string;
  resultId: string | null;
  visibility: string;
  shareSlug: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SavedStrategy = {
  id: string;
  name: string;
  rule: Record<string, unknown>;
  lastResultId: string | null;
  lastRunAt: string | null;
  visibility: string;
  shareSlug: string | null;
  createdAt: string;
  updatedAt: string;
};

async function backend<T>(path: string, init: RequestInit = {}, apiKey?: string): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("accept", "application/json");
  if (init.body) headers.set("content-type", "application/json");
  if (apiKey) headers.set("x-api-key", apiKey);
  const response = await fetch(`${API_URL}${path}`, { ...init, headers, cache: "no-store" });
  const text = await response.text();
  const body = text ? (JSON.parse(text) as unknown) : null;
  if (!response.ok) {
    const error = (body as { error?: { message?: string } } | null)?.error;
    throw new Error(error?.message ?? `Request failed (${response.status})`);
  }
  return body as T;
}

export function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export function defaultRange(days = 90): { from: string; to: string } {
  return { from: isoDaysAgo(days), to: new Date().toISOString() };
}

export function searchTokens(query: string, apiKey?: string): Promise<SearchResponse> {
  return backend(`/search?q=${encodeURIComponent(query)}`, {}, apiKey);
}

export function resolveToken(
  symbol: string,
  apiKey?: string,
): Promise<{ id: string; address: string; symbol: string; name: string; image: string | null; network: string }> {
  return backend(`/search/resolve?symbol=${encodeURIComponent(symbol)}`, {}, apiKey);
}

export function compareWindows(
  input: {
    address: string;
    symbol?: string;
    from: string;
    to: string;
    timeframe?: string;
    tz?: string;
    windowA: { startMinute: number; endMinute: number; label?: string };
    windowB: { startMinute: number; endMinute: number; label?: string };
  },
  apiKey?: string,
): Promise<WindowComparisonResult> {
  return backend(
    "/analytics/windows/compare",
    { method: "POST", body: JSON.stringify({ ...input, timeframe: input.timeframe ?? "hour", tz: input.tz ?? "UTC" }) },
    apiKey,
  );
}

export function crossWindow(
  input: {
    address: string;
    symbol?: string;
    from: string;
    to: string;
    timeframe?: string;
    tz?: string;
    when: { startMinute: number; endMinute: number; label?: string };
    then: { startMinute: number; endMinute: number; label?: string };
    condition?: "down" | "up";
    thresholdPct?: number;
  },
  apiKey?: string,
): Promise<CrossWindowResult> {
  return backend(
    "/analytics/windows/cross",
    {
      method: "POST",
      body: JSON.stringify({
        ...input,
        timeframe: input.timeframe ?? "hour",
        tz: input.tz ?? "UTC",
        condition: input.condition ?? "down",
        thresholdPct: input.thresholdPct ?? 1,
      }),
    },
    apiKey,
  );
}

export function testStrategy(input: Record<string, unknown>, apiKey?: string): Promise<StrategyResult> {
  return backend("/analytics/strategies/test", { method: "POST", body: JSON.stringify(input) }, apiKey);
}

export function getLatestBrief(apiKey?: string): Promise<Brief> {
  return backend("/briefs/latest", {}, apiKey);
}

export function saveAnalysis(
  input: { name: string; kind: string; request: Record<string, unknown>; resultId?: string; visibility?: string },
  apiKey?: string,
): Promise<SavedAnalysis> {
  return backend("/analytics/analyses", { method: "POST", body: JSON.stringify(input) }, apiKey);
}

export function saveStrategy(
  input: { name: string; rule: Record<string, unknown>; visibility?: string },
  apiKey?: string,
): Promise<SavedStrategy> {
  return backend("/analytics/strategies", { method: "POST", body: JSON.stringify(input) }, apiKey);
}

export function listSaved(apiKey?: string): Promise<{ analyses: SavedAnalysis[]; strategies: SavedStrategy[] }> {
  return Promise.all([
    backend<{ items: SavedAnalysis[] }>("/analytics/analyses", {}, apiKey),
    backend<{ items: SavedStrategy[] }>("/analytics/strategies", {}, apiKey),
  ]).then(([analyses, strategies]) => ({ analyses: analyses.items, strategies: strategies.items }));
}
