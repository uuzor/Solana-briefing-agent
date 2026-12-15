import crypto from 'node:crypto';
import type { Pool } from 'pg';
import {
  AiRunSchema,
  BriefSchema,
  UserInterestProfileSchema,
  type AiRun,
  type Brief,
  type InterestTag,
  type UserInterestProfile,
} from '@tail-brief/shared';
import { logger } from '../lib/logger';
import type { BriefListOptions, BriefNarrativeInput, BriefStore } from './briefStore';

function parseBrief(value: unknown): Brief | undefined {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return BriefSchema.parse(parsed);
  } catch (err) {
    logger.warn('brief.payload_invalid', { error: err instanceof Error ? err.message : String(err) });
    return undefined;
  }
}

function defaultProfile(): UserInterestProfile {
  return UserInterestProfileSchema.parse({});
}

function source(value: unknown): 'declared' | 'inferred_wallet' | 'inferred_behavior' | 'default' {
  return value === 'inferred_wallet' || value === 'inferred_behavior' || value === 'default'
    ? value
    : 'declared';
}

function mapTag(row: any): InterestTag {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    parentId: row.parent_id ?? null,
    metadata: row.metadata ?? undefined,
  };
}

export class PostgresBriefStore implements BriefStore {
  constructor(private readonly pool: Pool) {}

  async getInterestProfile(userId: string): Promise<UserInterestProfile> {
    const [profile, interests, tokens, exclusions] = await Promise.all([
      this.pool.query('SELECT * FROM user_profiles WHERE user_id = $1', [userId]),
      this.pool.query(
        `SELECT ui.tag_id, ui.weight, ui.source,
                it.id, it.kind, it.label, it.parent_id, it.metadata
           FROM user_interests ui
           JOIN interest_tags it ON it.id = ui.tag_id
          WHERE ui.user_id = $1
          ORDER BY ui.weight DESC, it.label`,
        [userId],
      ),
      this.pool.query(
        `SELECT network, address, coin_id, symbol, name, weight, source
           FROM user_token_interests
          WHERE user_id = $1
          ORDER BY weight DESC, created_at`,
        [userId],
      ),
      this.pool.query(
        'SELECT kind, value FROM user_exclusions WHERE user_id = $1 ORDER BY kind, value',
        [userId],
      ),
    ]);

    const p = profile.rows[0];
    const candidate = {
      preferences: p
        ? {
            timezone: p.timezone,
            language: p.language,
            briefFrequency: p.brief_frequency,
            maxItems: Number(p.max_items),
            riskAppetite: p.risk_appetite,
          }
        : {},
      interests: interests.rows.map((row) => ({
        tagId: row.tag_id,
        weight: Number(row.weight),
        source: source(row.source),
        tag: mapTag(row),
      })),
      tokens: tokens.rows.map((row) => ({
        network: row.network,
        address: row.address,
        coinId: row.coin_id ?? undefined,
        symbol: row.symbol ?? undefined,
        name: row.name ?? undefined,
        weight: Number(row.weight),
        source: source(row.source),
      })),
      exclusions: exclusions.rows.map((row) => ({ kind: row.kind, value: row.value })),
    };

    const parsed = UserInterestProfileSchema.safeParse(candidate);
    if (!parsed.success) {
      logger.warn('brief.interest_profile_invalid', {
        userId,
        error: parsed.error.issues[0]?.message,
      });
      return defaultProfile();
    }
    return parsed.data;
  }

  async saveBrief(brief: Brief): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO briefs
           (id, user_id, wallet_id, kind, status, as_of, generated_at, summary, payload,
            share_slug, visibility, model, prompt_version, cost_usd, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16)
         ON CONFLICT (id) DO UPDATE SET
           user_id = EXCLUDED.user_id, wallet_id = EXCLUDED.wallet_id, kind = EXCLUDED.kind,
           status = EXCLUDED.status, as_of = EXCLUDED.as_of, generated_at = EXCLUDED.generated_at,
           summary = EXCLUDED.summary, payload = EXCLUDED.payload, share_slug = EXCLUDED.share_slug,
           visibility = EXCLUDED.visibility, model = EXCLUDED.model,
           prompt_version = EXCLUDED.prompt_version, cost_usd = EXCLUDED.cost_usd,
           updated_at = EXCLUDED.updated_at`,
        [
          brief.id,
          brief.userId,
          brief.walletId ?? null,
          brief.kind,
          brief.status,
          brief.asOf,
          brief.generatedAt,
          brief.summary,
          JSON.stringify(brief),
          brief.shareSlug ?? null,
          brief.visibility,
          brief.model ?? null,
          brief.promptVersion ?? null,
          0,
          brief.createdAt,
          brief.updatedAt,
        ],
      );

      await client.query('DELETE FROM brief_items WHERE brief_id = $1', [brief.id]);
      await client.query('DELETE FROM citations WHERE brief_id = $1', [brief.id]);

      for (const section of brief.sections) {
        for (let i = 0; i < section.items.length; i += 1) {
          const item = section.items[i];
          await client.query(
            `INSERT INTO brief_items
               (id, brief_id, section, rank, symbol, address, name, title, why,
                metric_ids, citation_ids, materiality, metadata)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13::jsonb)`,
            [
              crypto.randomUUID(),
              brief.id,
              section.type,
              i + 1,
              item.symbol ?? null,
              item.address ?? null,
              item.name ?? null,
              item.title,
              item.why ?? null,
              JSON.stringify(item.metricIds),
              JSON.stringify(item.citationIds),
              item.materiality ?? null,
              JSON.stringify({
                ...(item.metadata ?? {}),
                itemId: item.id,
                interestTagIds: item.interestTagIds ?? [],
                interestWeight: item.interestWeight ?? null,
              }),
            ],
          );
        }
      }

      for (const citation of brief.citations) {
        await client.query(
          `INSERT INTO citations
             (brief_id, citation_key, endpoint, params, fetched_at, source_url, response_hash)
           VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7)`,
          [
            brief.id,
            citation.id,
            citation.endpoint,
            JSON.stringify(citation.params),
            citation.fetchedAt,
            citation.sourceUrl ?? null,
            citation.responseHash ?? null,
          ],
        );
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getBrief(userId: string, id: string): Promise<Brief | undefined> {
    const res = await this.pool.query(
      'SELECT payload FROM briefs WHERE user_id = $1 AND id = $2',
      [userId, id],
    );
    return res.rows[0] ? parseBrief(res.rows[0].payload) : undefined;
  }

  async getLatestBrief(userId: string): Promise<Brief | undefined> {
    const res = await this.pool.query(
      'SELECT payload FROM briefs WHERE user_id = $1 ORDER BY generated_at DESC LIMIT 1',
      [userId],
    );
    return res.rows[0] ? parseBrief(res.rows[0].payload) : undefined;
  }

  async listBriefs(userId: string, opts: BriefListOptions = {}): Promise<Brief[]> {
    const params: unknown[] = [userId];
    let sql = 'SELECT payload FROM briefs WHERE user_id = $1';
    if (opts.status) {
      params.push(opts.status);
      sql += ` AND status = $${params.length}`;
    }
    if (opts.kind) {
      params.push(opts.kind);
      sql += ` AND kind = $${params.length}`;
    }
    params.push(opts.limit ?? 20);
    sql += ` ORDER BY generated_at DESC LIMIT $${params.length}`;
    const res = await this.pool.query(sql, params);
    return res.rows.map((row) => parseBrief(row.payload)).filter((b): b is Brief => Boolean(b));
  }

  async updateBriefNarrative(
    userId: string,
    id: string,
    input: BriefNarrativeInput,
  ): Promise<Brief | undefined> {
    const brief = await this.getBrief(userId, id);
    if (!brief) return undefined;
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
    const parsed = AiRunSchema.parse(run);
    await this.pool.query(
      `INSERT INTO ai_runs
         (id, brief_id, user_id, provider, model, prompt_version, status,
          input_tokens, output_tokens, cost_usd, latency_ms, error, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        parsed.id,
        parsed.briefId ?? null,
        parsed.userId ?? null,
        parsed.provider,
        parsed.model,
        parsed.promptVersion ?? null,
        parsed.status,
        parsed.inputTokens ?? null,
        parsed.outputTokens ?? null,
        parsed.costUsd ?? null,
        parsed.latencyMs ?? null,
        parsed.error ?? null,
        parsed.createdAt,
      ],
    );
  }
}
