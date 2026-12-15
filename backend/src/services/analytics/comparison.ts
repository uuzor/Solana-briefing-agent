import {
  ANALYTICS_ENGINE_VERSION,
  canonicalRequest,
  type AnalyticsCacheMeta,
  type Citation,
  type DataQuality,
  type WindowComparisonRequest,
  type WindowComparisonResult,
  type WindowStats,
} from '@tail-brief/shared';
import type { AppContext } from '../../context';
import { aggregateWindow, bucketByLocalDay, expectedWindowCandles } from './buckets';
import { buyHoldReturnPct, randomWindowStats } from './baselines';
import { loadCandles } from './candles';
import { buildDataQuality } from './dataQuality';
import {
  bootstrapDifferenceCI,
  hashSeed,
  mean,
  median,
  round,
  stdev,
} from './stats';

const BUCKETS = [-10, -5, -2, -1, 0, 1, 2, 5, 10];

function bucketLabel(index: number): string {
  if (index === 0) return `<${BUCKETS[0]}%`;
  if (index === BUCKETS.length) return `>${BUCKETS[BUCKETS.length - 1]}%`;
  return `${BUCKETS[index - 1]}..${BUCKETS[index]}%`;
}

function bucketIndex(value: number): number {
  for (let i = 0; i < BUCKETS.length; i += 1) {
    if (value < BUCKETS[i]) return i;
  }
  return BUCKETS.length;
}

function statsFor(
  label: string,
  returns: number[],
  ranges: number[],
  volumes: number[],
  consistencyPct: number,
): WindowStats {
  return {
    label,
    days: returns.length,
    meanReturnPct: round(mean(returns)),
    medianReturnPct: round(median(returns)),
    stdevPct: round(stdev(returns)),
    meanRangePct: round(mean(ranges)),
    meanVolumeUsd: round(mean(volumes), 2),
    upDayRatePct: round(returns.length ? (returns.filter((value) => value > 0).length / returns.length) * 100 : 0),
    consistencyScorePct: round(consistencyPct),
  };
}

export async function compareWindows(
  ctx: AppContext,
  request: WindowComparisonRequest,
  cache: AnalyticsCacheMeta,
): Promise<WindowComparisonResult> {
  const loaded = await loadCandles(
    ctx,
    request.network,
    request.address,
    request.timeframe,
    request.from,
    request.to,
  );
  const days = bucketByLocalDay(loaded.candles, request.tz);
  const dates = [...days.keys()].sort();
  const aReturns: number[] = [];
  const bReturns: number[] = [];
  const aRanges: number[] = [];
  const bRanges: number[] = [];
  const aVolumes: number[] = [];
  const bVolumes: number[] = [];
  const daily: WindowComparisonResult['daily'] = [];
  let excludedDays = 0;
  let aWins = 0;
  let bWins = 0;

  for (const date of dates) {
    const day = days.get(date)!;
    const a = aggregateWindow(day, request.windowA, request.tz, request.timeframe);
    const b = aggregateWindow(day, request.windowB, request.tz, request.timeframe);
    if (!a.complete || !b.complete || a.returnPct === null || b.returnPct === null) {
      excludedDays += 1;
      daily.push({
        date,
        aReturnPct: a.returnPct,
        bReturnPct: b.returnPct,
        deltaPct: a.returnPct !== null && b.returnPct !== null ? round(a.returnPct - b.returnPct) : null,
        aVolumeUsd: round(a.volumeUsd, 2),
        bVolumeUsd: round(b.volumeUsd, 2),
      });
      continue;
    }
    aReturns.push(a.returnPct);
    bReturns.push(b.returnPct);
    aRanges.push(a.rangePct ?? 0);
    bRanges.push(b.rangePct ?? 0);
    aVolumes.push(a.volumeUsd);
    bVolumes.push(b.volumeUsd);
    if (a.returnPct > b.returnPct) aWins += 1;
    else if (b.returnPct > a.returnPct) bWins += 1;
    daily.push({
      date,
      aReturnPct: round(a.returnPct),
      bReturnPct: round(b.returnPct),
      deltaPct: round(a.returnPct - b.returnPct),
      aVolumeUsd: round(a.volumeUsd, 2),
      bVolumeUsd: round(b.volumeUsd, 2),
    });
  }

  const paired = aReturns.length;
  const consistency = paired ? (Math.max(aWins, bWins) / paired) * 100 : 0;
  const a = statsFor(request.windowA.label ?? 'Window A', aReturns, aRanges, aVolumes, consistency);
  const b = statsFor(request.windowB.label ?? 'Window B', bReturns, bRanges, bVolumes, consistency);
  const deltaPct = round(mean(aReturns) - mean(bReturns));
  const seed = hashSeed(canonicalRequest(request));
  const confidence = bootstrapDifferenceCI(aReturns, bReturns, seed);
  const baselineRandom = randomWindowStats(
    loaded.candles,
    expectedWindowCandles(request.windowA, request.timeframe),
    seed + 7,
  );

  const distribution = Array.from({ length: BUCKETS.length + 1 }, (_, index) => ({
    bucket: bucketLabel(index),
    a: 0,
    b: 0,
  }));
  for (const value of aReturns) distribution[bucketIndex(value)].a += 1;
  for (const value of bReturns) distribution[bucketIndex(value)].b += 1;

  const dataQuality: DataQuality = buildDataQuality({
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
    a,
    b,
    deltaPct,
    daily,
    distribution,
    confidence,
    baseline: {
      buyHoldReturnPct: round(buyHoldReturnPct(loaded.candles)),
      randomWindowMeanPct: round(baselineRandom.meanPct),
      randomWindowP05Pct: round(baselineRandom.p05Pct),
      randomWindowP95Pct: round(baselineRandom.p95Pct),
    },
    dataQuality,
    citations: [loaded.citation],
    attribution: 'Data by CoinGecko API',
    asOf: new Date().toISOString(),
  };
}
