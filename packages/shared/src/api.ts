import { z } from 'zod';
import {
  BriefKindSchema,
  BriefNarrativeSchema,
  BriefSchema,
  BriefStatusSchema,
  BriefVisibilitySchema,
  ISO_DATETIME,
} from './brief';

export const CreateBriefRequestSchema = z.object({
  walletId: z.string().uuid().optional(),
  kind: BriefKindSchema.default('on_demand'),
  asOf: ISO_DATETIME.optional(),
  narrate: z.boolean().default(false),
});
export type CreateBriefRequest = z.infer<typeof CreateBriefRequestSchema>;

export const BriefListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(200).optional(),
  status: BriefStatusSchema.optional(),
  kind: BriefKindSchema.optional(),
});
export type BriefListQuery = z.infer<typeof BriefListQuerySchema>;

export const BriefListResponseSchema = z.object({
  items: z.array(BriefSchema),
  nextCursor: z.string().nullable().optional(),
});
export type BriefListResponse = z.infer<typeof BriefListResponseSchema>;

export const NarrateBriefRequestSchema = z.object({
  force: z.boolean().default(false),
});
export type NarrateBriefRequest = z.infer<typeof NarrateBriefRequestSchema>;

export const NarrativeUsageSchema = z.object({
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  costUsd: z.number().nonnegative().optional(),
  latencyMs: z.number().int().nonnegative().optional(),
});
export type NarrativeUsage = z.infer<typeof NarrativeUsageSchema>;

export const BriefNarrativeUpdateSchema = BriefNarrativeSchema.extend({
  provider: z.string().min(1).max(80).optional(),
  model: z.string().min(1).max(120).optional(),
  promptVersion: z.string().max(80).optional(),
  usage: NarrativeUsageSchema.optional(),
  status: z.enum(['succeeded', 'failed', 'skipped']).default('succeeded'),
  error: z.string().max(2000).optional(),
});
export type BriefNarrativeUpdate = z.infer<typeof BriefNarrativeUpdateSchema>;

export const ShareBriefRequestSchema = z.object({
  visibility: BriefVisibilitySchema.default('public'),
});
export type ShareBriefRequest = z.infer<typeof ShareBriefRequestSchema>;

export const ShareBriefResponseSchema = z.object({
  shareSlug: z.string().regex(/^[a-z0-9-]{6,64}$/),
  url: z.string().url().optional(),
});
export type ShareBriefResponse = z.infer<typeof ShareBriefResponseSchema>;

export const BriefResponseSchema = BriefSchema;
export type BriefResponse = z.infer<typeof BriefResponseSchema>;
