import type { CoinGeckoClient } from '../coingecko/client';
import { config } from '../config';
import { AppError } from '../lib/errors';
import { missingRanges } from '../store/historyStore';
import type { HistoryPoint, HistorySegment, HistoryStoreLike } from '../store/historyTypes';

export const TIMEFRAME_SECONDS = {
  day: 86_400,
  hour: 3_600,
  minute: 60,
} as const;
export type OhlcvTimeframe = keyof typeof TIMEFRAME_SECONDS;

const MAX_RANGE_SECONDS: Record<OhlcvTimeframe, number> = {
  day: 5 * 365 * 86_400,
  hour: 2 * 365 * 86_400,
  minute: 7 * 86_400,
};
const PAGE_LIMIT = 1_000;
const FIELDS = ['open', 'high', 'low', 'close', 'volume'];

export interface OhlcvCandle {
  ts: number;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface OhlcvHistoryResult {
  network: string;
  address: string;
  timeframe: OhlcvTimeframe;
  from: string;
  to: string;
  source: 'store' | 'upstream' | 'mixed';
  fetchedPages: number;
  candles: OhlcvCandle[];
  points: number;
  coverage: { from: string | null; to: string | null };
  storedAt: string | null;
  asOf: string;
  attribution: string;
  sources: Array<{ endpoint: string; fetchedAt: string }>;
}

function toIso(ts: number | null): string | null {
  return ts === null ? null : new Date(ts * 1000).toISOString();
}

function pointToCandle(point: HistoryPoint): OhlcvCandle {
  const [ts, open = 0, high = 0, low = 0, close = 0, volume = 0] = point;
  return {
    ts,
    time: new Date(ts * 1000).toISOString(),
    open,
    high,
    low,
    close,
    volume,
  };
}

async function fetchRange(
  cg: CoinGeckoClient,
  history: HistoryStoreLike,
  network: string,
  address: string,
  timeframe: OhlcvTimeframe,
  range: HistorySegment,
): Promise<number> {
  const endpoint = `/onchain/networks/${network}/tokens/${address}/ohlcv/${timeframe}`;
  let before = range.to + 1;
  let pages = 0;
  let oldest = Number.POSITIVE_INFINITY;

  while (pages < config.ohlcvMaxPages) {
    const attrs = await cg.tokenOhlcv(network, address, timeframe, {
      beforeTimestamp: before,
      limit: PAGE_LIMIT,
      currency: 'usd',
    });
    const list = attrs.ohlcv_list ?? [];
    if (list.length === 0) break;

    const points: HistoryPoint[] = list
      .map(
        (row) =>
          [
            Number(row[0]),
            Number(row[1]),
            Number(row[2]),
            Number(row[3]),
            Number(row[4]),
            Number(row[5]),
          ] as HistoryPoint,
      )
      .filter((point) => point.every((value) => Number.isFinite(value)))
      .filter((point) => point[0] >= range.from && point[0] <= range.to);

    if (points.length > 0) {
      await history.merge('ohlcv', network, address, timeframe, FIELDS, points, endpoint);
    }

    pages += 1;
    const pageOldest = Math.min(
      ...list.map((row) => Number(row[0])).filter((value) => Number.isFinite(value)),
    );
    if (!Number.isFinite(pageOldest) || pageOldest >= before) break;
    oldest = Math.min(oldest, pageOldest);
    if (oldest <= range.from) break;
    before = oldest;
  }

  if (pages >= config.ohlcvMaxPages && oldest > range.from) {
    throw new AppError(
      422,
      'History range needs too many upstream pages; request a smaller range',
      'history_page_limit',
    );
  }

  // Even a sparse/empty upstream response is authoritative for this window; do
  // not ask CoinGecko for the same closed range again.
  await history.markCovered('ohlcv', network, address, timeframe, range, endpoint);
  return pages;
}

/**
 * Ensures the requested OHLCV window is in the persistent store. Only gaps are
 * fetched; the open tail is refreshed by a small overlap so the current candle
 * is not stale. Closed history is never requested twice.
 */
export async function ensureOhlcv(
  cg: CoinGeckoClient,
  history: HistoryStoreLike,
  network: string,
  address: string,
  timeframe: OhlcvTimeframe,
  from: number,
  to: number,
): Promise<OhlcvHistoryResult> {
  const seconds = TIMEFRAME_SECONDS[timeframe];
  if (to - from > MAX_RANGE_SECONDS[timeframe]) {
    throw new AppError(
      400,
      `Range too large for ${timeframe}; max ${Math.round(MAX_RANGE_SECONDS[timeframe] / 86_400)} days`,
      'range_too_large',
    );
  }

  const before = await history.getSeries('ohlcv', network, address, timeframe);
  const hadStoredInRange = Boolean(
    before?.points.some((point) => point[0] >= from && point[0] <= to),
  );
  const gaps = missingRanges(before?.segments ?? [], from, to);

  const lastTo = before?.segments.length
    ? before.segments[before.segments.length - 1].to
    : null;
  const overlap = seconds * config.historyOverlapCandles;
  const refreshTail =
    to >= Math.floor(Date.now() / 1000) - seconds * 2 &&
    (lastTo === null || to > lastTo - overlap) &&
    !gaps.some((gap) => gap.from <= to && gap.to >= to - overlap);
  if (refreshTail) gaps.push({ from: Math.max(from, to - overlap + 1), to });

  let fetchedPages = 0;
  for (const gap of gaps) {
    fetchedPages += await fetchRange(cg, history, network, address, timeframe, gap);
  }

  const series = await history.getSeries('ohlcv', network, address, timeframe);
  if (!series) {
    throw new AppError(404, 'No OHLCV history found for this range', 'not_found');
  }
  const candles = series.points
    .filter((point) => point[0] >= from && point[0] <= to)
    .map(pointToCandle);
  if (candles.length === 0) {
    throw new AppError(404, 'No OHLCV history found for this range', 'not_found');
  }

  const source = fetchedPages === 0 ? 'store' : hadStoredInRange ? 'mixed' : 'upstream';
  return {
    network,
    address,
    timeframe,
    from: new Date(from * 1000).toISOString(),
    to: new Date(to * 1000).toISOString(),
    source,
    fetchedPages,
    candles,
    points: candles.length,
    coverage: {
      from: toIso(series.segments[0]?.from ?? null),
      to: toIso(series.segments[series.segments.length - 1]?.to ?? null),
    },
    storedAt: series.updatedAt,
    asOf: new Date().toISOString(),
    attribution: 'Data by CoinGecko API',
    sources: series.sourceEndpoint
      ? [{ endpoint: series.sourceEndpoint, fetchedAt: series.updatedAt }]
      : [],
  };
}
