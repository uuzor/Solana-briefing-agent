import type { DataQuality, Timeframe } from '@tail-brief/shared';

export interface DataQualityInput {
  timeframe: Timeframe;
  candles: number;
  expectedCandles: number;
  excludedDays?: number;
  firstCandle?: string | null;
  lastCandle?: string | null;
}

export function buildDataQuality(input: DataQualityInput): DataQuality {
  const coveragePct = input.expectedCandles > 0
    ? Math.min(100, (input.candles / input.expectedCandles) * 100)
    : 0;
  let warning: string | null = null;
  if (input.candles === 0) warning = 'No candles were returned for this range.';
  else if (coveragePct < 50) warning = `Only ${coveragePct.toFixed(0)}% of expected candles are available; treat this result as indicative.`;
  else if (coveragePct < 80) warning = `${coveragePct.toFixed(0)}% candle coverage; some days were excluded.`;
  return {
    timeframe: input.timeframe,
    candles: input.candles,
    expectedCandles: input.expectedCandles,
    coveragePct: Math.round(coveragePct * 100) / 100,
    firstCandle: input.firstCandle ?? null,
    lastCandle: input.lastCandle ?? null,
    excludedDays: input.excludedDays ?? 0,
    warning,
  };
}
