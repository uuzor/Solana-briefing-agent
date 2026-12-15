import {
  ANALYTICS_ENGINE_VERSION,
  canonicalRequest,
  type AnalyticsCacheMeta,
  type CrossWindowRequest,
  type CrossWindowResult,
} from '@tail-brief/shared';
import type { AppContext } from '../../context';
import { aggregateWindow, bucketByLocalDay } from './buckets';
import { loadCandles } from './candles';
import { buildDataQuality } from './dataQuality';
import { bootstrapMeanCI, hashSeed, mean, median, round } from './stats';

export async function crossWindow(
  ctx: AppContext,
  request: CrossWindowRequest,
  cache: AnalyticsCacheMeta,
): Promise<CrossWindowResult> {
  const loaded = await loadCandles(
    ctx,
    request.network,
    request.address,
    request.timeframe,
    request.from,
    request.to,
  );
  const days = bucketByLocalDay(loaded.candles, request.tz);
  const daily: CrossWindowResult['daily'] = [];
  let excludedDays = 0;
  for (const date of [...days.keys()].sort()) {
    const day = days.get(date)!;
    const when = aggregateWindow(day, request.when, request.tz, request.timeframe);
    const then = aggregateWindow(day, request.then, request.tz, request.timeframe);
    if (!when.complete || !then.complete || when.returnPct === null || then.returnPct === null) {
      excludedDays += 1;
      continue;
    }
    const matches =
      request.condition === 'down'
        ? when.returnPct <= -Math.abs(request.thresholdPct)
        : when.returnPct >= Math.abs(request.thresholdPct);
    if (matches) {
      daily.push({
        date,
        whenReturnPct: round(when.returnPct),
        thenReturnPct: round(then.returnPct),
      });
    }
  }
  const thenReturns = daily.map((row) => row.thenReturnPct);
  const confidence = bootstrapMeanCI(thenReturns, hashSeed(canonicalRequest(request)));
  const dataQuality = buildDataQuality({
    timeframe: request.timeframe,
    candles: loaded.candles.length,
    expectedCandles: loaded.dataQuality.expectedCandles,
    excludedDays,
    firstCandle: loaded.dataQuality.firstCandle,
    lastCandle: loaded.dataQuality.lastCandle,
  });
  return {
    engineVersion: ANALYTICS_ENGINE_VERSION,
    cache,
    request,
    n: thenReturns.length,
    meanThenReturnPct: round(mean(thenReturns)),
    medianThenReturnPct: round(median(thenReturns)),
    upRatePct: round(thenReturns.length ? (thenReturns.filter((value) => value > 0).length / thenReturns.length) * 100 : 0),
    confidence,
    daily,
    dataQuality,
    citations: [loaded.citation],
    attribution: 'Data by CoinGecko API',
    asOf: new Date().toISOString(),
  };
}
