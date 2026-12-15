import type { OhlcvCandle } from '../history';
import { percentile, seededRandom } from './stats';

export function buyHoldReturnPct(candles: OhlcvCandle[]): number {
  if (candles.length < 2) return 0;
  const first = candles[0];
  const last = candles[candles.length - 1];
  return first.open > 0 ? (last.close / first.open - 1) * 100 : 0;
}

export function buyHoldUsd(candles: OhlcvCandle[], capitalUsd: number): number {
  if (candles.length < 2) return capitalUsd;
  const first = candles[0];
  const last = candles[candles.length - 1];
  return first.open > 0 ? capitalUsd * (last.close / first.open) : capitalUsd;
}

export interface RandomWindowStats {
  meanPct: number;
  p05Pct: number;
  p95Pct: number;
  samples: number;
}

export function randomWindowStats(
  candles: OhlcvCandle[],
  windowCandles: number,
  seed: number,
  samples = 600,
): RandomWindowStats {
  if (candles.length < 2 || windowCandles < 1) {
    return { meanPct: 0, p05Pct: 0, p95Pct: 0, samples: 0 };
  }
  const width = Math.min(windowCandles, candles.length);
  const maxStart = candles.length - width;
  const random = seededRandom(seed);
  const returns: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    const start = Math.floor(random() * (maxStart + 1));
    const first = candles[start];
    const last = candles[start + width - 1];
    if (first.open > 0) returns.push((last.close / first.open - 1) * 100);
  }
  const avg = returns.length ? returns.reduce((sum, value) => sum + value, 0) / returns.length : 0;
  return {
    meanPct: avg,
    p05Pct: percentile(returns, 5),
    p95Pct: percentile(returns, 95),
    samples: returns.length,
  };
}

export interface RandomEntryStats {
  meanUsd: number;
  p95Usd: number;
  samples: number;
}

export function randomEntryEquity(
  candles: OhlcvCandle[],
  holdCandles: number,
  capitalUsd: number,
  leverage: number,
  side: 'long' | 'short',
  seed: number,
  samples = 300,
): RandomEntryStats {
  if (candles.length < 2 || holdCandles < 1) {
    return { meanUsd: capitalUsd, p95Usd: capitalUsd, samples: 0 };
  }
  const width = Math.min(holdCandles, candles.length - 1);
  const maxStart = candles.length - width - 1;
  const random = seededRandom(seed);
  const finals: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    const start = Math.floor(random() * (maxStart + 1));
    const entry = candles[start + 1].open;
    const exit = candles[start + width].close;
    const move = entry > 0 ? exit / entry - 1 : 0;
    const pnl = capitalUsd * leverage * move * (side === 'long' ? 1 : -1);
    finals.push(Math.max(0, capitalUsd + pnl));
  }
  const avg = finals.length ? finals.reduce((sum, value) => sum + value, 0) / finals.length : capitalUsd;
  return { meanUsd: avg, p95Usd: percentile(finals, 95), samples: finals.length };
}
