import { z } from 'zod';
import { CitationSchema, ISO_DATETIME } from './brief';

export const ANALYTICS_ENGINE_VERSION = '2026-12-15.1';

export const TimeframeSchema = z.enum(['day', 'hour', 'minute']);
export type Timeframe = z.infer<typeof TimeframeSchema>;

/** Minutes from local midnight; endMinute is exclusive and 1440 is the end of day. */
export const TimeWindowSchema = z
  .object({
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
    label: z.string().max(40).optional(),
  })
  .refine((window) => window.startMinute !== window.endMinute, {
    message: 'A window must have a non-zero length',
  });
export type TimeWindow = z.infer<typeof TimeWindowSchema>;

export const WindowStatsSchema = z.object({
  label: z.string(),
  days: z.number().int().nonnegative(),
  meanReturnPct: z.number(),
  medianReturnPct: z.number(),
  stdevPct: z.number(),
  meanRangePct: z.number(),
  meanVolumeUsd: z.number(),
  upDayRatePct: z.number(),
  consistencyScorePct: z.number(),
});
export type WindowStats = z.infer<typeof WindowStatsSchema>;

export const ConfidenceSchema = z.object({
  n: z.number().int().nonnegative(),
  method: z.enum(['bootstrap', 't']),
  ciLowPct: z.number(),
  ciHighPct: z.number(),
  level: z.number().default(0.95),
});
export type Confidence = z.infer<typeof ConfidenceSchema>;

export const DataQualitySchema = z.object({
  timeframe: TimeframeSchema,
  candles: z.number().int().nonnegative(),
  expectedCandles: z.number().int().nonnegative(),
  coveragePct: z.number(),
  firstCandle: ISO_DATETIME.nullable(),
  lastCandle: ISO_DATETIME.nullable(),
  excludedDays: z.number().int().nonnegative(),
  warning: z.string().max(200).nullable(),
});
export type DataQuality = z.infer<typeof DataQualitySchema>;

export const AnalyticsCacheMetaSchema = z.object({
  state: z.enum(['hit', 'miss', 'replaced']),
  cachedAt: ISO_DATETIME.nullable(),
  key: z.string(),
});
export type AnalyticsCacheMeta = z.infer<typeof AnalyticsCacheMetaSchema>;

export const WindowComparisonRequestSchema = z.object({
  network: z.string().default('solana'),
  address: z.string().min(1),
  symbol: z.string().max(32).optional(),
  from: ISO_DATETIME,
  to: ISO_DATETIME,
  timeframe: TimeframeSchema.default('hour'),
  tz: z.string().default('UTC'),
  windowA: TimeWindowSchema,
  windowB: TimeWindowSchema,
  metrics: z.array(z.enum(['return', 'volatility', 'range', 'volume'])).default(['return']),
  refresh: z.boolean().default(false),
});
export type WindowComparisonRequest = z.infer<typeof WindowComparisonRequestSchema>;

export const WindowComparisonResultSchema = z.object({
  engineVersion: z.string(),
  cache: AnalyticsCacheMetaSchema,
  request: WindowComparisonRequestSchema,
  a: WindowStatsSchema,
  b: WindowStatsSchema,
  deltaPct: z.number(),
  daily: z.array(
    z.object({
      date: z.string(),
      aReturnPct: z.number().nullable(),
      bReturnPct: z.number().nullable(),
      deltaPct: z.number().nullable(),
      aVolumeUsd: z.number(),
      bVolumeUsd: z.number(),
    }),
  ),
  distribution: z.array(
    z.object({ bucket: z.string(), a: z.number().int(), b: z.number().int() }),
  ),
  confidence: ConfidenceSchema,
  baseline: z.object({
    buyHoldReturnPct: z.number(),
    randomWindowMeanPct: z.number(),
    randomWindowP05Pct: z.number(),
    randomWindowP95Pct: z.number(),
  }),
  dataQuality: DataQualitySchema,
  citations: z.array(CitationSchema),
  attribution: z.string(),
  asOf: ISO_DATETIME,
});
export type WindowComparisonResult = z.infer<typeof WindowComparisonResultSchema>;

export const CrossWindowRequestSchema = z.object({
  network: z.string().default('solana'),
  address: z.string().min(1),
  symbol: z.string().max(32).optional(),
  from: ISO_DATETIME,
  to: ISO_DATETIME,
  timeframe: TimeframeSchema.default('hour'),
  tz: z.string().default('UTC'),
  when: TimeWindowSchema,
  then: TimeWindowSchema,
  condition: z.enum(['down', 'up']).default('down'),
  thresholdPct: z.number().default(1),
  refresh: z.boolean().default(false),
});
export type CrossWindowRequest = z.infer<typeof CrossWindowRequestSchema>;

export const CrossWindowResultSchema = z.object({
  engineVersion: z.string(),
  cache: AnalyticsCacheMetaSchema,
  request: CrossWindowRequestSchema,
  n: z.number().int().nonnegative(),
  meanThenReturnPct: z.number(),
  medianThenReturnPct: z.number(),
  upRatePct: z.number(),
  confidence: ConfidenceSchema,
  daily: z.array(
    z.object({
      date: z.string(),
      whenReturnPct: z.number(),
      thenReturnPct: z.number(),
    }),
  ),
  dataQuality: DataQualitySchema,
  citations: z.array(CitationSchema),
  attribution: z.string(),
  asOf: ISO_DATETIME,
});
export type CrossWindowResult = z.infer<typeof CrossWindowResultSchema>;

export const StrategySummarySchema = z.object({
  trades: z.number().int(),
  winRatePct: z.number(),
  finalEquityUsd: z.number(),
  totalReturnPct: z.number(),
  maxDrawdownPct: z.number(),
  liquidations: z.number().int(),
  profitFactor: z.number().nullable(),
});
export type StrategySummary = z.infer<typeof StrategySummarySchema>;

export const StrategyConditionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('price_compare'),
    atMinute: z.number().int().min(0).max(1439),
    vsMinute: z.number().int().min(0).max(1439),
    operator: z.enum(['<', '>', '<=', '>=']),
    offsetPct: z.number().default(0),
  }),
  z.object({
    type: z.literal('pct_move'),
    window: TimeWindowSchema,
    operator: z.enum(['<', '>']),
    thresholdPct: z.number(),
  }),
  z.object({
    type: z.literal('day_of_week'),
    days: z.array(z.number().int().min(0).max(6)).min(1),
  }),
]);
export type StrategyCondition = z.infer<typeof StrategyConditionSchema>;

export const StrategyActionSchema = z.object({
  side: z.enum(['long', 'short']),
  leverage: z.number().min(1).max(10).default(1),
  holdMinutes: z.number().int().min(15).max(1440),
  stopLossPct: z.number().nullable().default(null),
  takeProfitPct: z.number().nullable().default(null),
  feeBps: z.number().min(0).default(10),
  slippageBps: z.number().min(0).default(10),
  maintenanceMarginPct: z.number().default(0.5),
});
export type StrategyAction = z.infer<typeof StrategyActionSchema>;

export const StrategyRuleSchema = z.object({
  network: z.string().default('solana'),
  address: z.string().min(1),
  symbol: z.string().max(32).optional(),
  condition: StrategyConditionSchema,
  action: StrategyActionSchema,
  capitalUsd: z.number().positive().default(1000),
  from: ISO_DATETIME,
  to: ISO_DATETIME,
  tz: z.string().default('UTC'),
  timeframe: TimeframeSchema.default('hour'),
  refresh: z.boolean().default(false),
});
export type StrategyRule = z.infer<typeof StrategyRuleSchema>;

export const StrategyTradeSchema = z.object({
  entryAt: ISO_DATETIME,
  exitAt: ISO_DATETIME,
  side: z.string(),
  entryPrice: z.number(),
  exitPrice: z.number(),
  pnlUsd: z.number(),
  pnlPct: z.number(),
  exitReason: z.enum(['hold', 'stop', 'target', 'liquidation', 'end']),
  equityAfterUsd: z.number(),
});
export type StrategyTrade = z.infer<typeof StrategyTradeSchema>;

export const StrategyResultSchema = z.object({
  engineVersion: z.string(),
  cache: AnalyticsCacheMetaSchema,
  rule: StrategyRuleSchema,
  trades: z.array(StrategyTradeSchema),
  equityCurve: z.array(z.object({ t: ISO_DATETIME, equityUsd: z.number() })),
  summary: StrategySummarySchema,
  baselines: z.object({
    buyHoldUsd: z.number(),
    randomEntryMeanUsd: z.number(),
    randomEntryP95Usd: z.number(),
  }),
  split: z.object({ train: StrategySummarySchema, test: StrategySummarySchema }).optional(),
  confidence: ConfidenceSchema,
  dataQuality: DataQualitySchema,
  caveats: z.array(z.string()),
  citations: z.array(CitationSchema),
  attribution: z.string(),
  asOf: ISO_DATETIME,
});
export type StrategyResult = z.infer<typeof StrategyResultSchema>;

export const SessionPresetSchema = z.object({
  id: z.string(),
  label: z.string(),
  tz: z.string().default('UTC'),
  window: TimeWindowSchema,
  description: z.string(),
});
export type SessionPreset = z.infer<typeof SessionPresetSchema>;

export const SESSION_PRESETS: SessionPreset[] = [
  {
    id: 'asia',
    label: 'Asia',
    tz: 'UTC',
    window: { startMinute: 0, endMinute: 480, label: 'Asia 00:00-08:00 UTC' },
    description: 'Asian session, UTC.',
  },
  {
    id: 'london',
    label: 'London',
    tz: 'UTC',
    window: { startMinute: 420, endMinute: 960, label: 'London 07:00-16:00 UTC' },
    description: 'London session, UTC.',
  },
  {
    id: 'new-york',
    label: 'New York',
    tz: 'UTC',
    window: { startMinute: 780, endMinute: 1260, label: 'New York 13:00-21:00 UTC' },
    description: 'New York session, UTC.',
  },
  {
    id: 'weekday',
    label: 'Weekday',
    tz: 'UTC',
    window: { startMinute: 0, endMinute: 1440, label: 'Weekday full day' },
    description: 'Full UTC day, weekdays only.',
  },
];

/** Stable JSON with sorted keys, used for cache keys and reproducible seeds. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
}

export function canonicalRequest(value: unknown): string {
  return canonicalJson(value);
}
