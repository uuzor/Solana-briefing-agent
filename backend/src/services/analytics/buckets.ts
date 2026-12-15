import type { TimeWindow, Timeframe } from '@tail-brief/shared';
import type { OhlcvCandle } from '../history';
import { localParts } from './time';

export interface DayBucket {
  date: string;
  weekday: number;
  candles: OhlcvCandle[];
}

export function bucketByLocalDay(candles: OhlcvCandle[], timeZone: string): Map<string, DayBucket> {
  const days = new Map<string, DayBucket>();
  for (const candle of candles) {
    const parts = localParts(candle.ts, timeZone);
    let day = days.get(parts.date);
    if (!day) {
      day = { date: parts.date, weekday: parts.weekday, candles: [] };
      days.set(parts.date, day);
    }
    day.candles.push(candle);
  }
  for (const day of days.values()) day.candles.sort((a, b) => a.ts - b.ts);
  return days;
}

export function inWindow(minute: number, window: TimeWindow): boolean {
  if (window.startMinute < window.endMinute) {
    return minute >= window.startMinute && minute < window.endMinute;
  }
  return minute >= window.startMinute || minute < window.endMinute;
}

export function windowDurationMinutes(window: TimeWindow): number {
  const raw = window.endMinute - window.startMinute;
  return raw > 0 ? raw : raw + 1440;
}

export function expectedWindowCandles(window: TimeWindow, timeframe: Timeframe): number {
  const tf = timeframe === 'day' ? 1440 : timeframe === 'hour' ? 60 : 1;
  return Math.max(1, Math.ceil(windowDurationMinutes(window) / tf));
}

export function sliceWindow(day: DayBucket, window: TimeWindow, timeZone: string): OhlcvCandle[] {
  return day.candles.filter((candle) => {
    const parts = localParts(candle.ts, timeZone);
    return inWindow(parts.hour * 60 + parts.minute, window);
  });
}

export interface WindowAggregate {
  candles: OhlcvCandle[];
  returnPct: number | null;
  rangePct: number | null;
  volumeUsd: number;
  complete: boolean;
}

export function aggregateWindow(
  day: DayBucket,
  window: TimeWindow,
  timeZone: string,
  timeframe: Timeframe,
): WindowAggregate {
  const candles = sliceWindow(day, window, timeZone);
  const expected = expectedWindowCandles(window, timeframe);
  if (candles.length === 0) {
    return { candles, returnPct: null, rangePct: null, volumeUsd: 0, complete: false };
  }
  const first = candles[0];
  const last = candles[candles.length - 1];
  const high = Math.max(...candles.map((candle) => candle.high));
  const low = Math.min(...candles.map((candle) => candle.low));
  const volumeUsd = candles.reduce((sum, candle) => sum + candle.volume, 0);
  const returnPct = first.open > 0 ? (last.close / first.open - 1) * 100 : null;
  const rangePct = first.open > 0 ? ((high - low) / first.open) * 100 : null;
  return {
    candles,
    returnPct,
    rangePct,
    volumeUsd,
    complete: candles.length >= Math.max(1, Math.ceil(expected * 0.8)),
  };
}

export function findCandleAtMinute(
  day: DayBucket,
  minute: number,
  timeZone: string,
): OhlcvCandle | undefined {
  return day.candles.find((candle) => {
    const parts = localParts(candle.ts, timeZone);
    return parts.hour * 60 + parts.minute === minute;
  });
}
