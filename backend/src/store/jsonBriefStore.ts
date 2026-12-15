import fs from 'node:fs';
import path from 'node:path';
import {
  AiRunSchema,
  BriefSchema,
  UserInterestProfileSchema,
  type AiRun,
  type Brief,
  type UserInterestProfile,
} from '@tail-brief/shared';
import { config } from '../config';
import { logger } from '../lib/logger';
import type {
  BriefListOptions,
  BriefNarrativeInput,
  BriefStore,
} from './briefStore';

interface BriefFile {
  version: 1;
  briefs: Record<string, Brief>;
}

interface InterestFile {
  version: 1;
  profiles: Record<string, UserInterestProfile>;
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn('brief.file_load_failed', { file, error: String(err) });
    }
    return fallback;
  }
}

function writeJson(file: string, value: unknown): void {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

/**
 * File-backed brief fallback for local development. The canonical Brief JSON is
 * stored as-is; Postgres is the primary implementation.
 */
export class JsonBriefStore implements BriefStore {
  private readonly briefFile: string;
  private readonly interestFile: string;
  private readonly aiRunFile: string;
  private briefs: BriefFile;
  private interests: InterestFile;
  private aiRuns: AiRun[];

  constructor(dir: string = config.dataDir) {
    fs.mkdirSync(dir, { recursive: true });
    this.briefFile = path.join(dir, 'briefs.json');
    this.interestFile = path.join(dir, 'interests.json');
    this.aiRunFile = path.join(dir, 'ai-runs.json');
    this.briefs = readJson<BriefFile>(this.briefFile, { version: 1, briefs: {} });
    this.interests = readJson<InterestFile>(this.interestFile, { version: 1, profiles: {} });
    this.aiRuns = readJson<AiRun[]>(this.aiRunFile, []);
    this.briefs = {
      version: 1,
      briefs: this.briefs?.briefs ?? {},
    };
    this.interests = {
      version: 1,
      profiles: this.interests?.profiles ?? {},
    };
    this.aiRuns = Array.isArray(this.aiRuns) ? this.aiRuns : [];
  }

  async getInterestProfile(userId: string): Promise<UserInterestProfile> {
    const candidate = this.interests.profiles[userId];
    if (!candidate) return UserInterestProfileSchema.parse({});
    const parsed = UserInterestProfileSchema.safeParse(candidate);
    if (!parsed.success) {
      logger.warn('brief.interest_profile_invalid', {
        userId,
        error: parsed.error.issues[0]?.message,
      });
      return UserInterestProfileSchema.parse({});
    }
    return parsed.data;
  }

  async saveBrief(brief: Brief): Promise<void> {
    this.briefs.briefs[brief.id] = BriefSchema.parse(brief);
    writeJson(this.briefFile, this.briefs);
  }

  async getBrief(userId: string, id: string): Promise<Brief | undefined> {
    const brief = this.briefs.briefs[id];
    return brief && brief.userId === userId ? brief : undefined;
  }

  async getLatestBrief(userId: string): Promise<Brief | undefined> {
    return this.listBriefs(userId, { limit: 1 }).then((briefs) => briefs[0]);
  }

  async listBriefs(userId: string, opts: BriefListOptions = {}): Promise<Brief[]> {
    return Object.values(this.briefs.briefs)
      .filter(
        (brief) =>
          brief.userId === userId &&
          (!opts.status || brief.status === opts.status) &&
          (!opts.kind || brief.kind === opts.kind),
      )
      .sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt))
      .slice(0, opts.limit ?? 20);
  }

  async updateBriefNarrative(
    userId: string,
    id: string,
    input: BriefNarrativeInput,
  ): Promise<Brief | undefined> {
    const brief = this.briefs.briefs[id];
    if (!brief || brief.userId !== userId) return undefined;
    const updated: Brief = {
      ...brief,
      narrative: input.narrative,
      model: input.model ?? brief.model,
      promptVersion: input.promptVersion ?? brief.promptVersion,
      updatedAt: new Date().toISOString(),
    };
    await this.saveBrief(updated);
    return updated;
  }

  async saveAiRun(run: AiRun): Promise<void> {
    this.aiRuns.push(AiRunSchema.parse(run));
    writeJson(this.aiRunFile, this.aiRuns);
  }
}
