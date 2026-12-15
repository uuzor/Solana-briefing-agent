import { z } from 'zod';
import { BriefPersonalizationSchema } from './interests';

export const ISO_DATETIME = z.string().datetime({ offset: true });

export const BRIEF_KINDS = ['daily', 'weekly', 'alert', 'on_demand'] as const;
export const BriefKindSchema = z.enum(BRIEF_KINDS);
export type BriefKind = z.infer<typeof BriefKindSchema>;

export const BRIEF_STATUSES = ['queued', 'collecting', 'narrating', 'ready', 'failed'] as const;
export const BriefStatusSchema = z.enum(BRIEF_STATUSES);
export type BriefStatus = z.infer<typeof BriefStatusSchema>;

export const BRIEF_VISIBILITIES = ['private', 'public'] as const;
export const BriefVisibilitySchema = z.enum(BRIEF_VISIBILITIES);
export type BriefVisibility = z.infer<typeof BriefVisibilitySchema>;

export const BRIEF_SECTION_TYPES = [
  'wallet',
  'movers',
  'interests',
  'rwa',
  'safety',
  'news',
  'macro',
  'discovery',
] as const;
export const BriefSectionTypeSchema = z.enum(BRIEF_SECTION_TYPES);
export type BriefSectionType = z.infer<typeof BriefSectionTypeSchema>;

export const METRIC_KINDS = [
  'price',
  'change',
  'value',
  'spread',
  'safety',
  'flow',
  'macro',
  'count',
] as const;
export const MetricKindSchema = z.enum(METRIC_KINDS);
export type MetricKind = z.infer<typeof MetricKindSchema>;

export const METRIC_UNITS = ['usd', 'pct', 'bps', 'count', 'score', 'boolean', 'text'] as const;
export const MetricUnitSchema = z.enum(METRIC_UNITS);
export type MetricUnit = z.infer<typeof MetricUnitSchema>;

const CitationParamSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/**
 * A citation is the audit link between a rendered number and the CoinGecko call
 * that produced it. `id` is brief-local (for example `m1`), so the same id can
 * appear in a Brief JSON and in the `citations` table without colliding.
 */
export const CitationSchema = z.object({
  id: z.string().min(1).max(64),
  endpoint: z.string().min(1),
  params: z.record(CitationParamSchema).default({}),
  fetchedAt: ISO_DATETIME,
  sourceUrl: z.string().url().optional(),
  responseHash: z.string().min(1).optional(),
});
export type Citation = z.infer<typeof CitationSchema>;

export const MetricSchema = z.object({
  id: z.string().min(1).max(64),
  kind: MetricKindSchema,
  label: z.string().min(1).max(120),
  value: z.union([z.number(), z.string(), z.boolean(), z.null()]),
  unit: MetricUnitSchema.optional(),
  citationId: z.string().min(1).max(64),
  asOf: ISO_DATETIME,
  metadata: z.record(z.unknown()).optional(),
});
export type Metric = z.infer<typeof MetricSchema>;

export const BriefWalletSchema = z.object({
  network: z.string().min(1).default('solana'),
  address: z.string().min(1),
  label: z.string().max(80).nullable().optional(),
  totalValueUsd: z.number().finite().nonnegative(),
  change24hUsd: z.number().finite(),
  change24hPct: z.number().finite(),
  holdingsCount: z.number().int().nonnegative().optional(),
});
export type BriefWallet = z.infer<typeof BriefWalletSchema>;

export const BriefItemSchema = z.object({
  id: z.string().min(1).max(64),
  symbol: z.string().max(32).optional(),
  address: z.string().max(128).optional(),
  name: z.string().max(120).optional(),
  title: z.string().min(1).max(160),
  why: z.string().max(240).optional(),
  metricIds: z.array(z.string().min(1).max(64)).min(1),
  citationIds: z.array(z.string().min(1).max(64)).min(1),
  interestTagIds: z.array(z.string().min(1).max(80)).optional(),
  interestWeight: z.number().min(0).max(1).optional(),
  materiality: z.number().finite().optional(),
  metadata: z.record(z.unknown()).optional(),
});
export type BriefItem = z.infer<typeof BriefItemSchema>;

export const BriefSectionSchema = z.object({
  type: BriefSectionTypeSchema,
  title: z.string().min(1).max(80),
  items: z.array(BriefItemSchema).default([]),
});
export type BriefSection = z.infer<typeof BriefSectionSchema>;

const NO_DIGITS = /^[^\d]*$/;

/**
 * The LLM contract. The model may only write connective prose; every number is
 * rendered separately from a Metric, so digits in this payload are a failure.
 */
export const BriefNarrativeSchema = z.object({
  summary: z
    .string()
    .min(1)
    .max(240)
    .regex(NO_DIGITS, 'summary must not contain digits'),
  items: z
    .array(
      z.object({
        metricId: z.string().min(1).max(64),
        why: z.string().min(1).max(120).regex(NO_DIGITS, 'why must not contain digits'),
      }),
    )
    .max(8),
});
export type BriefNarrative = z.infer<typeof BriefNarrativeSchema>;

export const BriefSchema = z
  .object({
    id: z.string().uuid(),
    userId: z.string().uuid(),
    walletId: z.string().uuid().nullable().optional(),
    kind: BriefKindSchema.default('on_demand'),
    status: BriefStatusSchema.default('queued'),
    asOf: ISO_DATETIME,
    generatedAt: ISO_DATETIME,
    wallet: BriefWalletSchema.nullable().optional(),
    personalization: BriefPersonalizationSchema.optional(),
    summary: z.string().max(1000).default(''),
    narrative: BriefNarrativeSchema.optional(),
    sections: z.array(BriefSectionSchema).default([]),
    metrics: z.array(MetricSchema).default([]),
    citations: z.array(CitationSchema).default([]),
    attribution: z.string().max(120).default('Data by CoinGecko API'),
    model: z.string().max(120).optional(),
    promptVersion: z.string().max(80).optional(),
    shareSlug: z
      .string()
      .regex(/^[a-z0-9-]{6,64}$/)
      .optional(),
    visibility: BriefVisibilitySchema.default('private'),
    createdAt: ISO_DATETIME,
    updatedAt: ISO_DATETIME,
  })
  .superRefine((brief, ctx) => {
    const metricIds = new Set(brief.metrics.map((metric) => metric.id));
    const citationIds = new Set(brief.citations.map((citation) => citation.id));

    for (let i = 0; i < brief.metrics.length; i += 1) {
      const metric = brief.metrics[i];
      if (!citationIds.has(metric.citationId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['metrics', i, 'citationId'],
          message: `Unknown citation "${metric.citationId}"`,
        });
      }
    }

    if (brief.narrative) {
      for (let i = 0; i < brief.narrative.items.length; i += 1) {
        const item = brief.narrative.items[i];
        if (!metricIds.has(item.metricId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['narrative', 'items', i, 'metricId'],
            message: `Unknown metric "${item.metricId}"`,
          });
        }
      }
    }

    for (let s = 0; s < brief.sections.length; s += 1) {
      const section = brief.sections[s];
      for (let i = 0; i < section.items.length; i += 1) {
        const item = section.items[i];
        for (const metricId of item.metricIds) {
          if (!metricIds.has(metricId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['sections', s, 'items', i, 'metricIds'],
              message: `Unknown metric "${metricId}"`,
            });
          }
        }
        for (const citationId of item.citationIds) {
          if (!citationIds.has(citationId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['sections', s, 'items', i, 'citationIds'],
              message: `Unknown citation "${citationId}"`,
            });
          }
        }
      }
    }
  });
export type Brief = z.infer<typeof BriefSchema>;


export const DELIVERY_CHANNELS = ['web', 'telegram', 'email', 'push'] as const;
export const DeliveryChannelSchema = z.enum(DELIVERY_CHANNELS);
export type DeliveryChannel = z.infer<typeof DeliveryChannelSchema>;

export const DELIVERY_STATUSES = ['pending', 'sent', 'failed', 'skipped'] as const;
export const DeliveryStatusSchema = z.enum(DELIVERY_STATUSES);
export type DeliveryStatus = z.infer<typeof DeliveryStatusSchema>;

export const DeliverySchema = z.object({
  id: z.string().uuid(),
  briefId: z.string().uuid(),
  userId: z.string().uuid(),
  channel: DeliveryChannelSchema,
  status: DeliveryStatusSchema,
  externalId: z.string().max(160).nullable().optional(),
  error: z.string().max(2000).nullable().optional(),
  sentAt: ISO_DATETIME.nullable().optional(),
  createdAt: ISO_DATETIME,
});
export type Delivery = z.infer<typeof DeliverySchema>;

export const AI_RUN_STATUSES = ['pending', 'succeeded', 'failed', 'skipped'] as const;
export const AiRunStatusSchema = z.enum(AI_RUN_STATUSES);
export type AiRunStatus = z.infer<typeof AiRunStatusSchema>;

export const AiRunSchema = z.object({
  id: z.string().uuid(),
  briefId: z.string().uuid().nullable().optional(),
  userId: z.string().uuid().nullable().optional(),
  provider: z.string().min(1).max(80),
  model: z.string().min(1).max(120),
  promptVersion: z.string().max(80).optional(),
  status: AiRunStatusSchema,
  inputTokens: z.number().int().nonnegative().nullable().optional(),
  outputTokens: z.number().int().nonnegative().nullable().optional(),
  costUsd: z.number().nonnegative().nullable().optional(),
  latencyMs: z.number().int().nonnegative().nullable().optional(),
  error: z.string().max(2000).nullable().optional(),
  createdAt: ISO_DATETIME,
});
export type AiRun = z.infer<typeof AiRunSchema>;
