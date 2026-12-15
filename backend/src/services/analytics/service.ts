import crypto from 'node:crypto';
import {
  ANALYTICS_ENGINE_VERSION,
  canonicalRequest,
  type AnalyticsCacheMeta,
  type Timeframe,
} from '@tail-brief/shared';
import type { AppContext } from '../../context';
import {
  cacheTtlSeconds,
  isRangeClosed,
  type AnalyticsKind,
} from '../../store/analyticsStore';

export interface CachedRun<T> {
  result: T;
  resultId: string;
  cache: AnalyticsCacheMeta;
}

interface CacheableRequest {
  to: string;
  timeframe: Timeframe;
  refresh?: boolean;
}

export function analyticsCacheKey(kind: AnalyticsKind, request: unknown): string {
  return crypto
    .createHash('sha256')
    .update(`${ANALYTICS_ENGINE_VERSION}:${kind}:${canonicalRequest(request)}`)
    .digest('hex');
}

export async function runCached<T extends { cache: AnalyticsCacheMeta }>(
  ctx: AppContext,
  userId: string,
  kind: AnalyticsKind,
  request: CacheableRequest,
  compute: (cache: AnalyticsCacheMeta) => Promise<T>,
): Promise<CachedRun<T>> {
  const refresh = Boolean(request.refresh);
  const key = analyticsCacheKey(kind, { ...request, refresh: undefined });
  if (!refresh) {
    const cached = await ctx.analytics.getCached(key);
    if (cached) {
      return {
        result: {
          ...(cached.result as T),
          cache: { state: 'hit', cachedAt: cached.createdAt, key },
        },
        resultId: key,
        cache: { state: 'hit', cachedAt: cached.createdAt, key },
      };
    }
  }

  const meta: AnalyticsCacheMeta = {
    state: refresh ? 'replaced' : 'miss',
    cachedAt: null,
    key,
  };
  const result = await compute(meta);
  const rangeClosed = isRangeClosed(request.to, request.timeframe);
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + cacheTtlSeconds(request.timeframe, rangeClosed) * 1000).toISOString();
  await ctx.analytics.putCached(
    {
      cacheKey: key,
      kind,
      engineVersion: ANALYTICS_ENGINE_VERSION,
      request,
      result,
      rangeClosed,
      createdAt,
      expiresAt,
      hitCount: 0,
    },
    refresh,
  );
  await ctx.analytics.recordRun({
    id: crypto.randomUUID(),
    userId,
    kind,
    resultId: key,
    request,
    result,
    createdAt,
  });
  return { result, resultId: key, cache: meta };
}
