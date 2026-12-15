import type { OhlcvCandle } from '../history';
import { mean, stdev } from './stats';

export interface RegimeSplit {
  bull: number[];
  bear: number[];
  thresholdPct: number;
}

/** Splits candle returns around the 30-day trend proxy (mean of daily closes). */
export function splitByTrend(candles: OhlcvCandle[], window = 30): RegimeSplit {
  if (candles.length < window * 2) return { bull: [], bear: [], thresholdPct: 0 };
  const closes = candles.map((candle) => candle.close);
  const returns: number[] = [];
  let bull = 0;
  let bear = 0;
  for (let i = window; i < closes.length; i += 1) {
    const change = closes[i] / closes[i - window] - 1;
    returns.push(change * 100);
    if (change >= 0) bull += 1;
    else bear += 1;
  }
  return { bull: returns.slice(0, bull), bear: returns.slice(-bear), thresholdPct: 0 };
}

export function regimeStats(candles: OhlcvCandle[]): {
  meanReturnPct: number;
  volatilityPct: number;
  bullDays: number;
  bearDays: number;
} {
  const split = splitByTrend(candles);
  return {
    meanReturnPct: mean([...split.bull, ...split.bear]),
    volatilityPct: stdev([...split.bull, ...split.bear]),
    bullDays: split.bull.length,
    bearDays: split.bear.length,
  };
}
