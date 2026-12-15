import { z } from 'zod';
import { CreateBriefRequestSchema } from './api';
import { CitationSchema, ISO_DATETIME } from './brief';

export const ALERT_TYPES = [
  'mint_authority_change',
  'freeze_authority_change',
  'holder_share_above',
  'liquidity_below_usd',
  'liquidity_drop_pct',
  'price_above',
  'price_below',
] as const;
export const AlertTypeSchema = z.enum(ALERT_TYPES);
export type AgentAlertType = z.infer<typeof AlertTypeSchema>;

export const AlertProposalPayloadSchema = z
  .object({
    network: z.string().min(1).max(40).default('solana'),
    address: z.string().min(8).max(100),
    type: AlertTypeSchema,
    threshold: z.number().finite().optional(),
    symbol: z.string().max(40).optional(),
    name: z.string().max(120).optional(),
    addToWatchlist: z.boolean().default(true),
  })
  .superRefine((value, ctx) => {
    const numeric = ['holder_share_above', 'liquidity_below_usd', 'liquidity_drop_pct', 'price_above', 'price_below'];
    if (numeric.includes(value.type) && value.threshold === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `threshold is required for ${value.type}`, path: ['threshold'] });
    }
  });
export type AlertProposalPayload = z.infer<typeof AlertProposalPayloadSchema>;

export const WatchlistProposalPayloadSchema = z
  .object({
    network: z.string().min(1).max(40).default('solana'),
    address: z.string().min(8).max(100).optional(),
    coinId: z.string().trim().min(1).max(120).optional(),
    symbol: z.string().max(40).optional(),
    name: z.string().max(120).optional(),
    note: z.string().max(280).optional(),
  })
  .refine((value) => Boolean(value.address || value.coinId || value.symbol), {
    message: 'Provide address, coinId, or symbol',
  });
export type WatchlistProposalPayload = z.infer<typeof WatchlistProposalPayloadSchema>;

export const ProposalEvidenceSchema = z.object({
  resultId: z.string().min(1).max(128),
  citationIds: z.array(z.string()).min(1),
});
export type ProposalEvidence = z.infer<typeof ProposalEvidenceSchema>;

const proposalBase = {
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  rationale: z.string().min(1).max(280),
  evidence: ProposalEvidenceSchema,
  expiresAt: ISO_DATETIME,
};

export const ProposalSchema = z.discriminatedUnion('kind', [
  z.object({
    ...proposalBase,
    kind: z.literal('create_alert'),
    payload: AlertProposalPayloadSchema,
  }),
  z.object({
    ...proposalBase,
    kind: z.literal('create_brief'),
    payload: CreateBriefRequestSchema,
  }),
  z.object({
    ...proposalBase,
    kind: z.literal('add_to_watchlist'),
    payload: WatchlistProposalPayloadSchema,
  }),
]);
export type Proposal = z.infer<typeof ProposalSchema>;

export const AgentArtifactSchema = z.object({
  type: z.literal('artifact'),
  kind: z.enum(['window_comparison', 'cross_window', 'strategy', 'brief']),
  resultId: z.string(),
  result: z.unknown(),
});
export type AgentArtifact = z.infer<typeof AgentArtifactSchema>;

export const AgentUINodeSchema = z.discriminatedUnion('type', [
  AgentArtifactSchema,
  z.object({ type: z.literal('proposal'), proposal: ProposalSchema }),
  z.object({ type: z.literal('text'), text: z.string() }),
  z.object({ type: z.literal('trace'), tools: z.array(z.string()), cached: z.number().int().nonnegative() }),
]);
export type AgentUINode = z.infer<typeof AgentUINodeSchema>;

export const AgentUISchema = z.object({
  version: z.literal('coindaytime.ui.v1'),
  nodes: z.array(AgentUINodeSchema),
});
export type AgentUI = z.infer<typeof AgentUISchema>;

export const AgentStepSchema = z.object({
  at: ISO_DATETIME,
  type: z.enum(['tool', 'decision', 'error']),
  name: z.string(),
  args: z.unknown().optional(),
  ok: z.boolean(),
  resultId: z.string().optional(),
  summary: z.string().max(500).optional(),
});
export type AgentStep = z.infer<typeof AgentStepSchema>;

export const AgentRunSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  prompt: z.string().min(1).max(4000),
  status: z.enum(['running', 'succeeded', 'failed']),
  prose: z.string(),
  ui: AgentUISchema,
  proposals: z.array(ProposalSchema),
  steps: z.array(AgentStepSchema),
  citations: z.array(CitationSchema),
  toolCalls: z.number().int().nonnegative(),
  cached: z.number().int().nonnegative(),
  inputTokens: z.number().int().nonnegative().nullable(),
  outputTokens: z.number().int().nonnegative().nullable(),
  costUsd: z.number().nonnegative().nullable(),
  error: z.string().max(2000).nullable(),
  createdAt: ISO_DATETIME,
  updatedAt: ISO_DATETIME,
});
export type AgentRun = z.infer<typeof AgentRunSchema>;

export const StartAgentRunSchema = z.object({
  prompt: z.string().min(1).max(4000),
  context: z.record(z.unknown()).optional(),
});
export type StartAgentRun = z.infer<typeof StartAgentRunSchema>;

export const AgentRunListSchema = z.object({
  items: z.array(AgentRunSchema),
});
export type AgentRunList = z.infer<typeof AgentRunListSchema>;
