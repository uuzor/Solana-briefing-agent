import type { AgentRun, AnalyticsCacheMeta, Timeframe } from '@tail-brief/shared';

export type AnalyticsKind = 'window_compare' | 'cross' | 'strategy';

export interface CachedAnalyticsRow {
  cacheKey: string;
  kind: AnalyticsKind;
  engineVersion: string;
  request: unknown;
  result: unknown;
  rangeClosed: boolean;
  createdAt: string;
  expiresAt: string;
  hitCount: number;
}

export interface SavedAnalysis {
  id: string;
  userId: string;
  walletId: string | null;
  name: string;
  kind: AnalyticsKind;
  request: unknown;
  resultId: string | null;
  visibility: 'private' | 'public';
  shareSlug: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavedStrategy {
  id: string;
  userId: string;
  walletId: string | null;
  name: string;
  rule: unknown;
  lastResultId: string | null;
  lastRunAt: string | null;
  visibility: 'private' | 'public';
  shareSlug: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AnalyticsRun {
  id: string;
  userId: string;
  kind: AnalyticsKind;
  resultId: string;
  request: unknown;
  result: unknown;
  createdAt: string;
}

export interface SaveAnalysisInput {
  name: string;
  kind: AnalyticsKind;
  request: unknown;
  resultId?: string | null;
  walletId?: string | null;
  visibility?: 'private' | 'public';
}

export interface SaveStrategyInput {
  name: string;
  rule: unknown;
  walletId?: string | null;
  visibility?: 'private' | 'public';
}

export interface AnalyticsStore {
  getCached(cacheKey: string): Promise<CachedAnalyticsRow | undefined>;
  putCached(row: CachedAnalyticsRow, replace: boolean): Promise<'miss' | 'replaced'>;
  evictExpired(): Promise<number>;
  saveAnalysis(userId: string, input: SaveAnalysisInput): Promise<SavedAnalysis>;
  listAnalyses(userId: string): Promise<SavedAnalysis[]>;
  getAnalysis(userId: string, id: string): Promise<SavedAnalysis | undefined>;
  getPublicAnalysis(slug: string): Promise<SavedAnalysis | undefined>;
  replaceAnalysis(userId: string, id: string, input: SaveAnalysisInput): Promise<SavedAnalysis | undefined>;
  deleteAnalysis(userId: string, id: string): Promise<boolean>;
  saveStrategy(userId: string, input: SaveStrategyInput): Promise<SavedStrategy>;
  listStrategies(userId: string): Promise<SavedStrategy[]>;
  getStrategy(userId: string, id: string): Promise<SavedStrategy | undefined>;
  getPublicStrategy(slug: string): Promise<SavedStrategy | undefined>;
  replaceStrategy(userId: string, id: string, input: SaveStrategyInput): Promise<SavedStrategy | undefined>;
  deleteStrategy(userId: string, id: string): Promise<boolean>;
  markStrategyRun(userId: string, id: string, resultId: string, runAt: string): Promise<SavedStrategy | undefined>;
  recordRun(run: AnalyticsRun): Promise<void>;
  getRun(userId: string, id: string): Promise<AnalyticsRun | undefined>;
  saveAgentRun(run: AgentRun): Promise<AgentRun>;
  updateAgentRun(userId: string, id: string, patch: Partial<AgentRun>): Promise<AgentRun | undefined>;
  getAgentRun(userId: string, id: string): Promise<AgentRun | undefined>;
  listAgentRuns(userId: string, limit?: number): Promise<AgentRun[]>;
}

export function cacheMeta(row: CachedAnalyticsRow | undefined, key: string, state: AnalyticsCacheMeta['state']): AnalyticsCacheMeta {
  return {
    state,
    cachedAt: row?.createdAt ?? null,
    key,
  };
}

export function cacheTtlSeconds(timeframe: Timeframe, rangeClosed: boolean): number {
  if (rangeClosed) return 30 * 86_400;
  if (timeframe === 'minute') return 60;
  if (timeframe === 'hour') return 3_600;
  return 86_400;
}

export function isRangeClosed(toIso: string, timeframe: Timeframe): boolean {
  const seconds = timeframe === 'minute' ? 60 : timeframe === 'hour' ? 3_600 : 86_400;
  return Date.parse(toIso) < Date.now() - seconds * 2_000;
}

export function shareSlug(): string {
  return Math.random().toString(36).slice(2, 10);
}
