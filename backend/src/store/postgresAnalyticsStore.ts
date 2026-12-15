import crypto from 'node:crypto';
import type { Pool } from 'pg';
import {
  type AnalyticsRun,
  type AnalyticsStore,
  type CachedAnalyticsRow,
  type SaveAnalysisInput,
  type SaveStrategyInput,
  type SavedAnalysis,
  type SavedStrategy,
  shareSlug,
} from './analyticsStore';
import type { AgentRun } from '@tail-brief/shared';

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapCached(row: Record<string, unknown>): CachedAnalyticsRow {
  return {
    cacheKey: String(row.cache_key),
    kind: row.kind as CachedAnalyticsRow['kind'],
    engineVersion: String(row.engine_version),
    request: row.request,
    result: row.result,
    rangeClosed: Boolean(row.range_closed),
    createdAt: iso(row.created_at),
    expiresAt: iso(row.expires_at),
    hitCount: Number(row.hit_count),
  };
}

function mapAnalysis(row: Record<string, unknown>): SavedAnalysis {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    walletId: row.wallet_id ? String(row.wallet_id) : null,
    name: String(row.name),
    kind: row.kind as SavedAnalysis['kind'],
    request: row.request,
    resultId: row.result_id ? String(row.result_id) : null,
    visibility: row.visibility as SavedAnalysis['visibility'],
    shareSlug: row.share_slug ? String(row.share_slug) : null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapStrategy(row: Record<string, unknown>): SavedStrategy {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    walletId: row.wallet_id ? String(row.wallet_id) : null,
    name: String(row.name),
    rule: row.rule,
    lastResultId: row.last_result_id ? String(row.last_result_id) : null,
    lastRunAt: row.last_run_at ? iso(row.last_run_at) : null,
    visibility: row.visibility as SavedStrategy['visibility'],
    shareSlug: row.share_slug ? String(row.share_slug) : null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapAgentRun(row: Record<string, unknown>): AgentRun {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    prompt: String(row.prompt),
    status: row.status as AgentRun['status'],
    prose: String(row.prose ?? ''),
    ui: row.ui as AgentRun['ui'],
    proposals: row.proposals as AgentRun['proposals'],
    steps: row.steps as AgentRun['steps'],
    citations: row.citations as AgentRun['citations'],
    toolCalls: Number(row.tool_calls ?? 0),
    cached: Number(row.cached ?? 0),
    inputTokens: row.input_tokens === null || row.input_tokens === undefined ? null : Number(row.input_tokens),
    outputTokens: row.output_tokens === null || row.output_tokens === undefined ? null : Number(row.output_tokens),
    costUsd: row.cost_usd === null || row.cost_usd === undefined ? null : Number(row.cost_usd),
    error: row.error ? String(row.error) : null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapRun(row: Record<string, unknown>): AnalyticsRun {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    kind: row.kind as AnalyticsRun['kind'],
    resultId: String(row.result_id),
    request: row.request,
    result: row.result,
    createdAt: iso(row.created_at),
  };
}

export class PostgresAnalyticsStore implements AnalyticsStore {
  constructor(private readonly pool: Pool) {}

  async getCached(cacheKey: string): Promise<CachedAnalyticsRow | undefined> {
    const res = await this.pool.query('SELECT * FROM analytics_cache WHERE cache_key = $1', [cacheKey]);
    if (res.rowCount === 0) return undefined;
    const row = mapCached(res.rows[0]);
    if (Date.parse(row.expiresAt) <= Date.now()) {
      await this.pool.query('DELETE FROM analytics_cache WHERE cache_key = $1', [cacheKey]);
      return undefined;
    }
    await this.pool.query('UPDATE analytics_cache SET hit_count = hit_count + 1 WHERE cache_key = $1', [cacheKey]);
    return { ...row, hitCount: row.hitCount + 1 };
  }

  async putCached(row: CachedAnalyticsRow, replace: boolean): Promise<'miss' | 'replaced'> {
    const exists = await this.pool.query('SELECT 1 FROM analytics_cache WHERE cache_key = $1', [row.cacheKey]);
    await this.pool.query(
      `INSERT INTO analytics_cache
        (cache_key, kind, engine_version, request, result, range_closed, created_at, expires_at, hit_count)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0)
       ON CONFLICT (cache_key) DO UPDATE SET
         kind = excluded.kind,
         engine_version = excluded.engine_version,
         request = excluded.request,
         result = excluded.result,
         range_closed = excluded.range_closed,
         created_at = excluded.created_at,
         expires_at = excluded.expires_at`,
      [
        row.cacheKey,
        row.kind,
        row.engineVersion,
        JSON.stringify(row.request),
        JSON.stringify(row.result),
        row.rangeClosed,
        row.createdAt,
        row.expiresAt,
      ],
    );
    return exists.rowCount ? 'replaced' : 'miss';
  }

  async evictExpired(): Promise<number> {
    const res = await this.pool.query('DELETE FROM analytics_cache WHERE expires_at < now()');
    return res.rowCount ?? 0;
  }

  async saveAnalysis(userId: string, input: SaveAnalysisInput): Promise<SavedAnalysis> {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const res = await this.pool.query(
      `INSERT INTO saved_analyses
        (id, user_id, wallet_id, name, kind, request, result_id, visibility, share_slug, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10)
       RETURNING *`,
      [
        id,
        userId,
        input.walletId ?? null,
        input.name,
        input.kind,
        JSON.stringify(input.request),
        input.resultId ?? null,
        input.visibility ?? 'private',
        input.visibility === 'public' ? shareSlug() : null,
        now,
      ],
    );
    return mapAnalysis(res.rows[0]);
  }

  async listAnalyses(userId: string): Promise<SavedAnalysis[]> {
    const res = await this.pool.query(
      'SELECT * FROM saved_analyses WHERE user_id = $1 ORDER BY updated_at DESC',
      [userId],
    );
    return res.rows.map(mapAnalysis);
  }

  async getAnalysis(userId: string, id: string): Promise<SavedAnalysis | undefined> {
    const res = await this.pool.query('SELECT * FROM saved_analyses WHERE user_id = $1 AND id = $2', [userId, id]);
    return res.rowCount ? mapAnalysis(res.rows[0]) : undefined;
  }

  async getPublicAnalysis(slug: string): Promise<SavedAnalysis | undefined> {
    const res = await this.pool.query('SELECT * FROM saved_analyses WHERE visibility = $1 AND share_slug = $2', ['public', slug]);
    return res.rowCount ? mapAnalysis(res.rows[0]) : undefined;
  }

  async replaceAnalysis(userId: string, id: string, input: SaveAnalysisInput): Promise<SavedAnalysis | undefined> {
    const existing = await this.getAnalysis(userId, id);
    if (!existing) return undefined;
    const res = await this.pool.query(
      `UPDATE saved_analyses SET
        name = $3, kind = $4, request = $5, result_id = COALESCE($6, result_id),
        wallet_id = COALESCE($7, wallet_id), visibility = $8,
        share_slug = CASE WHEN $8 = 'public' THEN COALESCE(share_slug, $9) ELSE share_slug END,
        updated_at = now()
       WHERE user_id = $1 AND id = $2 RETURNING *`,
      [
        userId,
        id,
        input.name,
        input.kind,
        JSON.stringify(input.request),
        input.resultId ?? null,
        input.walletId ?? null,
        input.visibility ?? existing.visibility,
        shareSlug(),
      ],
    );
    return mapAnalysis(res.rows[0]);
  }

  async deleteAnalysis(userId: string, id: string): Promise<boolean> {
    const res = await this.pool.query('DELETE FROM saved_analyses WHERE user_id = $1 AND id = $2', [userId, id]);
    return Boolean(res.rowCount);
  }

  async saveStrategy(userId: string, input: SaveStrategyInput): Promise<SavedStrategy> {
    const now = new Date().toISOString();
    const res = await this.pool.query(
      `INSERT INTO saved_strategies
        (id, user_id, wallet_id, name, rule, visibility, share_slug, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8) RETURNING *`,
      [
        crypto.randomUUID(),
        userId,
        input.walletId ?? null,
        input.name,
        JSON.stringify(input.rule),
        input.visibility ?? 'private',
        input.visibility === 'public' ? shareSlug() : null,
        now,
      ],
    );
    return mapStrategy(res.rows[0]);
  }

  async listStrategies(userId: string): Promise<SavedStrategy[]> {
    const res = await this.pool.query(
      'SELECT * FROM saved_strategies WHERE user_id = $1 ORDER BY updated_at DESC',
      [userId],
    );
    return res.rows.map(mapStrategy);
  }

  async getStrategy(userId: string, id: string): Promise<SavedStrategy | undefined> {
    const res = await this.pool.query('SELECT * FROM saved_strategies WHERE user_id = $1 AND id = $2', [userId, id]);
    return res.rowCount ? mapStrategy(res.rows[0]) : undefined;
  }

  async getPublicStrategy(slug: string): Promise<SavedStrategy | undefined> {
    const res = await this.pool.query('SELECT * FROM saved_strategies WHERE visibility = $1 AND share_slug = $2', ['public', slug]);
    return res.rowCount ? mapStrategy(res.rows[0]) : undefined;
  }

  async replaceStrategy(userId: string, id: string, input: SaveStrategyInput): Promise<SavedStrategy | undefined> {
    const existing = await this.getStrategy(userId, id);
    if (!existing) return undefined;
    const res = await this.pool.query(
      `UPDATE saved_strategies SET
        name = $3, rule = $4, wallet_id = COALESCE($5, wallet_id), visibility = $6,
        share_slug = CASE WHEN $6 = 'public' THEN COALESCE(share_slug, $7) ELSE share_slug END,
        updated_at = now()
       WHERE user_id = $1 AND id = $2 RETURNING *`,
      [
        userId,
        id,
        input.name,
        JSON.stringify(input.rule),
        input.walletId ?? null,
        input.visibility ?? existing.visibility,
        shareSlug(),
      ],
    );
    return mapStrategy(res.rows[0]);
  }

  async deleteStrategy(userId: string, id: string): Promise<boolean> {
    const res = await this.pool.query('DELETE FROM saved_strategies WHERE user_id = $1 AND id = $2', [userId, id]);
    return Boolean(res.rowCount);
  }

  async markStrategyRun(userId: string, id: string, resultId: string, runAt: string): Promise<SavedStrategy | undefined> {
    const res = await this.pool.query(
      `UPDATE saved_strategies SET last_result_id = $3, last_run_at = $4, updated_at = now()
       WHERE user_id = $1 AND id = $2 RETURNING *`,
      [userId, id, resultId, runAt],
    );
    return res.rowCount ? mapStrategy(res.rows[0]) : undefined;
  }

  async recordRun(run: AnalyticsRun): Promise<void> {
    await this.pool.query(
      `INSERT INTO analytics_runs (id, user_id, kind, result_id, request, result, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [run.id, run.userId, run.kind, run.resultId, JSON.stringify(run.request), JSON.stringify(run.result), run.createdAt],
    );
  }

  async getRun(userId: string, id: string): Promise<AnalyticsRun | undefined> {
    const res = await this.pool.query('SELECT * FROM analytics_runs WHERE user_id = $1 AND id = $2', [userId, id]);
    return res.rowCount ? mapRun(res.rows[0]) : undefined;
  }

  async saveAgentRun(run: AgentRun): Promise<AgentRun> {
    await this.pool.query(
      `INSERT INTO agent_runs
        (id, user_id, prompt, status, prose, ui, proposals, steps, citations, tool_calls, cached, input_tokens, output_tokens, cost_usd, error, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       ON CONFLICT (id) DO UPDATE SET
         status = excluded.status, prose = excluded.prose, ui = excluded.ui,
         proposals = excluded.proposals, steps = excluded.steps, citations = excluded.citations,
         tool_calls = excluded.tool_calls, cached = excluded.cached,
         input_tokens = excluded.input_tokens, output_tokens = excluded.output_tokens,
         cost_usd = excluded.cost_usd, error = excluded.error, updated_at = excluded.updated_at`,
      [
        run.id, run.userId, run.prompt, run.status, run.prose,
        JSON.stringify(run.ui), JSON.stringify(run.proposals), JSON.stringify(run.steps), JSON.stringify(run.citations),
        run.toolCalls, run.cached, run.inputTokens, run.outputTokens, run.costUsd, run.error,
        run.createdAt, run.updatedAt,
      ],
    );
    return run;
  }

  async updateAgentRun(userId: string, id: string, patch: Partial<AgentRun>): Promise<AgentRun | undefined> {
    const existing = await this.getAgentRun(userId, id);
    if (!existing) return undefined;
    const next: AgentRun = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    return this.saveAgentRun(next);
  }

  async getAgentRun(userId: string, id: string): Promise<AgentRun | undefined> {
    const res = await this.pool.query('SELECT * FROM agent_runs WHERE user_id = $1 AND id = $2', [userId, id]);
    return res.rowCount ? mapAgentRun(res.rows[0]) : undefined;
  }

  async listAgentRuns(userId: string, limit = 20): Promise<AgentRun[]> {
    const res = await this.pool.query(
      'SELECT * FROM agent_runs WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
      [userId, limit],
    );
    return res.rows.map(mapAgentRun);
  }
}
