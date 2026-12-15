import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { logger } from '../lib/logger';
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

interface AnalyticsFile {
  version: 1;
  cache: Record<string, CachedAnalyticsRow>;
  analyses: SavedAnalysis[];
  strategies: SavedStrategy[];
  runs: AnalyticsRun[];
  agentRuns: AgentRun[];
}

function read(file: string): AnalyticsFile {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as AnalyticsFile;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn('analytics.file_load_failed', { file, error: String(err) });
    }
    return { version: 1, cache: {}, analyses: [], strategies: [], runs: [], agentRuns: [] };
  }
}

export class JsonAnalyticsStore implements AnalyticsStore {
  private readonly file: string;
  private data: AnalyticsFile;

  constructor(dir: string = config.dataDir) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'analytics.json');
    this.data = read(this.file);
  }

  private write(): void {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  async getCached(cacheKey: string): Promise<CachedAnalyticsRow | undefined> {
    const row = this.data.cache[cacheKey];
    if (!row) return undefined;
    if (Date.parse(row.expiresAt) <= Date.now()) {
      delete this.data.cache[cacheKey];
      this.write();
      return undefined;
    }
    row.hitCount += 1;
    this.write();
    return row;
  }

  async putCached(row: CachedAnalyticsRow, replace: boolean): Promise<'miss' | 'replaced'> {
    const existed = Boolean(this.data.cache[row.cacheKey]);
    if (existed && !replace) return 'replaced';
    this.data.cache[row.cacheKey] = row;
    this.write();
    return existed ? 'replaced' : 'miss';
  }

  async evictExpired(): Promise<number> {
    let count = 0;
    for (const [key, row] of Object.entries(this.data.cache)) {
      if (Date.parse(row.expiresAt) <= Date.now()) {
        delete this.data.cache[key];
        count += 1;
      }
    }
    if (count) this.write();
    return count;
  }

  async saveAnalysis(userId: string, input: SaveAnalysisInput): Promise<SavedAnalysis> {
    const now = new Date().toISOString();
    const row: SavedAnalysis = {
      id: crypto.randomUUID(),
      userId,
      walletId: input.walletId ?? null,
      name: input.name,
      kind: input.kind,
      request: input.request,
      resultId: input.resultId ?? null,
      visibility: input.visibility ?? 'private',
      shareSlug: input.visibility === 'public' ? shareSlug() : null,
      createdAt: now,
      updatedAt: now,
    };
    this.data.analyses.push(row);
    this.write();
    return row;
  }

  async listAnalyses(userId: string): Promise<SavedAnalysis[]> {
    return this.data.analyses
      .filter((row) => row.userId === userId)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async getAnalysis(userId: string, id: string): Promise<SavedAnalysis | undefined> {
    return this.data.analyses.find((row) => row.userId === userId && row.id === id);
  }

  async getPublicAnalysis(slug: string): Promise<SavedAnalysis | undefined> {
    return this.data.analyses.find((row) => row.visibility === 'public' && row.shareSlug === slug);
  }

  async replaceAnalysis(userId: string, id: string, input: SaveAnalysisInput): Promise<SavedAnalysis | undefined> {
    const row = await this.getAnalysis(userId, id);
    if (!row) return undefined;
    Object.assign(row, {
      name: input.name,
      kind: input.kind,
      request: input.request,
      resultId: input.resultId ?? row.resultId,
      walletId: input.walletId ?? row.walletId,
      visibility: input.visibility ?? row.visibility,
      shareSlug: input.visibility === 'public' ? row.shareSlug ?? shareSlug() : row.shareSlug,
      updatedAt: new Date().toISOString(),
    });
    this.write();
    return row;
  }

  async deleteAnalysis(userId: string, id: string): Promise<boolean> {
    const before = this.data.analyses.length;
    this.data.analyses = this.data.analyses.filter((row) => !(row.userId === userId && row.id === id));
    const changed = this.data.analyses.length !== before;
    if (changed) this.write();
    return changed;
  }

  async saveStrategy(userId: string, input: SaveStrategyInput): Promise<SavedStrategy> {
    const now = new Date().toISOString();
    const row: SavedStrategy = {
      id: crypto.randomUUID(),
      userId,
      walletId: input.walletId ?? null,
      name: input.name,
      rule: input.rule,
      lastResultId: null,
      lastRunAt: null,
      visibility: input.visibility ?? 'private',
      shareSlug: input.visibility === 'public' ? shareSlug() : null,
      createdAt: now,
      updatedAt: now,
    };
    this.data.strategies.push(row);
    this.write();
    return row;
  }

  async listStrategies(userId: string): Promise<SavedStrategy[]> {
    return this.data.strategies
      .filter((row) => row.userId === userId)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async getStrategy(userId: string, id: string): Promise<SavedStrategy | undefined> {
    return this.data.strategies.find((row) => row.userId === userId && row.id === id);
  }

  async getPublicStrategy(slug: string): Promise<SavedStrategy | undefined> {
    return this.data.strategies.find((row) => row.visibility === 'public' && row.shareSlug === slug);
  }

  async replaceStrategy(userId: string, id: string, input: SaveStrategyInput): Promise<SavedStrategy | undefined> {
    const row = await this.getStrategy(userId, id);
    if (!row) return undefined;
    Object.assign(row, {
      name: input.name,
      rule: input.rule,
      walletId: input.walletId ?? row.walletId,
      visibility: input.visibility ?? row.visibility,
      shareSlug: input.visibility === 'public' ? row.shareSlug ?? shareSlug() : row.shareSlug,
      updatedAt: new Date().toISOString(),
    });
    this.write();
    return row;
  }

  async deleteStrategy(userId: string, id: string): Promise<boolean> {
    const before = this.data.strategies.length;
    this.data.strategies = this.data.strategies.filter((row) => !(row.userId === userId && row.id === id));
    const changed = this.data.strategies.length !== before;
    if (changed) this.write();
    return changed;
  }

  async markStrategyRun(userId: string, id: string, resultId: string, runAt: string): Promise<SavedStrategy | undefined> {
    const row = await this.getStrategy(userId, id);
    if (!row) return undefined;
    row.lastResultId = resultId;
    row.lastRunAt = runAt;
    row.updatedAt = new Date().toISOString();
    this.write();
    return row;
  }

  async recordRun(run: AnalyticsRun): Promise<void> {
    this.data.runs.push(run);
    this.write();
  }

  async getRun(userId: string, id: string): Promise<AnalyticsRun | undefined> {
    return this.data.runs.find((run) => run.userId === userId && run.id === id);
  }

  async saveAgentRun(run: AgentRun): Promise<AgentRun> {
    this.data.agentRuns = this.data.agentRuns.filter((row) => row.id !== run.id);
    this.data.agentRuns.push(run);
    this.write();
    return run;
  }

  async updateAgentRun(userId: string, id: string, patch: Partial<AgentRun>): Promise<AgentRun | undefined> {
    const row = this.data.agentRuns.find((item) => item.userId === userId && item.id === id);
    if (!row) return undefined;
    Object.assign(row, patch, { updatedAt: new Date().toISOString() });
    this.write();
    return row;
  }

  async getAgentRun(userId: string, id: string): Promise<AgentRun | undefined> {
    return this.data.agentRuns.find((item) => item.userId === userId && item.id === id);
  }

  async listAgentRuns(userId: string, limit = 20): Promise<AgentRun[]> {
    return this.data.agentRuns
      .filter((item) => item.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, limit);
  }
}
