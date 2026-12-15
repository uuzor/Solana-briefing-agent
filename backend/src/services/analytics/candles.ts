import type { Citation, DataQuality, Timeframe } from '@tail-brief/shared';
import type { AppContext } from '../../context';
import { AppError } from '../../lib/errors';
import { ensureOhlcv, TIMEFRAME_SECONDS, type OhlcvCandle } from '../history';
import { buildDataQuality } from './dataQuality';

export interface LoadedCandles {
  candles: OhlcvCandle[];
  dataQuality: DataQuality;
  citation: Citation;
}

function epoch(iso: string): number {
  const value = Date.parse(iso);
  if (!Number.isFinite(value)) throw new AppError(400, 'Invalid date range', 'invalid_range');
  return Math.floor(value / 1000);
}

export async function loadCandles(
  ctx: AppContext,
  network: string,
  address: string,
  timeframe: Timeframe,
  fromIso: string,
  toIso: string,
  excludedDays = 0,
): Promise<LoadedCandles> {
  const from = epoch(fromIso);
  const to = epoch(toIso);
  if (from >= to) throw new AppError(400, 'from must be before to', 'invalid_range');
  const result = await ensureOhlcv(ctx.cg, ctx.history, network, address, timeframe, from, to);
  const seconds = TIMEFRAME_SECONDS[timeframe];
  const expectedCandles = Math.floor((to - from) / seconds) + 1;
  const candles = result.candles;
  const dataQuality = buildDataQuality({
    timeframe,
    candles: candles.length,
    expectedCandles,
    excludedDays,
    firstCandle: candles[0]?.time ?? null,
    lastCandle: candles[candles.length - 1]?.time ?? null,
  });
  const endpoint = `/onchain/networks/${network}/tokens/${address}/ohlcv/${timeframe}`;
  const params = { network, address, timeframe, from, to };
  const query = new URLSearchParams({ from: String(from), to: String(to) }).toString();
  return {
    candles,
    dataQuality,
    citation: {
      id: 'ohlcv',
      endpoint,
      params,
      fetchedAt: result.asOf,
      sourceUrl: `https://pro-api.coingecko.com/api/v3${endpoint}?${query}`,
    },
  };
}
