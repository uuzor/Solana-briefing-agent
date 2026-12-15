import { z } from 'zod';
import { ISO_DATETIME } from './brief';

export const BILLING_PLANS = ['free', 'pro'] as const;
export const BillingPlanSchema = z.enum(BILLING_PLANS);
export type BillingPlan = z.infer<typeof BillingPlanSchema>;

export const SUBSCRIPTION_STATUSES = ['active', 'past_due', 'canceled', 'expired'] as const;
export const SubscriptionStatusSchema = z.enum(SUBSCRIPTION_STATUSES);
export type SubscriptionStatus = z.infer<typeof SubscriptionStatusSchema>;

export const CREDIT_REASONS = [
  'pro_purchase',
  'pro_renewal',
  'free_trial',
  'ai_narrative',
  'premium_brief',
  'refund',
  'admin_grant',
  'adjustment',
] as const;
export const CreditReasonSchema = z.enum(CREDIT_REASONS);
export type CreditReason = z.infer<typeof CreditReasonSchema>;

export const BillingEntitlementsSchema = z.object({
  maxWallets: z.number().int().nonnegative(),
  maxWatchlist: z.number().int().nonnegative(),
  maxAlerts: z.number().int().nonnegative(),
  dailyBrief: z.boolean(),
  realtimeAlerts: z.boolean(),
  aiNarrative: z.boolean(),
  historyDays: z.number().int().nonnegative(),
  shareLinks: z.boolean(),
});
export type BillingEntitlements = z.infer<typeof BillingEntitlementsSchema>;

export const BILLING_ENTITLEMENTS: Record<BillingPlan, BillingEntitlements> = {
  free: {
    maxWallets: 1,
    maxWatchlist: 10,
    maxAlerts: 5,
    dailyBrief: true,
    realtimeAlerts: false,
    aiNarrative: false,
    historyDays: 30,
    shareLinks: true,
  },
  pro: {
    maxWallets: 5,
    maxWatchlist: 100,
    maxAlerts: 50,
    dailyBrief: true,
    realtimeAlerts: true,
    aiNarrative: true,
    historyDays: 365,
    shareLinks: true,
  },
};

export const PRO_PLAN_CREDITS = 100;
export const PRO_PLAN_DAYS = 30;

export const BillingStatusSchema = z.object({
  plan: BillingPlanSchema,
  status: SubscriptionStatusSchema,
  creditsRemaining: z.number().int().nonnegative(),
  creditsGranted: z.number().int().nonnegative(),
  creditsUsed: z.number().int().nonnegative(),
  periodStart: ISO_DATETIME.nullable(),
  periodEnd: ISO_DATETIME.nullable(),
  entitlements: BillingEntitlementsSchema,
  canUseAiNarrative: z.boolean(),
  canGenerateBrief: z.boolean(),
  updatedAt: ISO_DATETIME,
});
export type BillingStatus = z.infer<typeof BillingStatusSchema>;

export const CreditLedgerEntrySchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  delta: z.number().int(),
  reason: CreditReasonSchema,
  reference: z.string().max(200).nullable().optional(),
  balanceAfter: z.number().int().nonnegative(),
  metadata: z.record(z.unknown()).optional(),
  createdAt: ISO_DATETIME,
});
export type CreditLedgerEntry = z.infer<typeof CreditLedgerEntrySchema>;

export const BillingLedgerQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type BillingLedgerQuery = z.infer<typeof BillingLedgerQuerySchema>;

export const BillingLedgerResponseSchema = z.object({
  items: z.array(CreditLedgerEntrySchema),
  nextCursor: z.string().nullable().optional(),
});
export type BillingLedgerResponse = z.infer<typeof BillingLedgerResponseSchema>;

export const GrantCreditsRequestSchema = z.object({
  credits: z.number().int().min(1).max(100_000).default(PRO_PLAN_CREDITS),
  reason: CreditReasonSchema.default('admin_grant'),
  reference: z.string().max(200).optional(),
  idempotencyKey: z.string().max(200).optional(),
  plan: BillingPlanSchema.optional(),
  periodDays: z.number().int().min(1).max(366).optional(),
});
export type GrantCreditsRequest = z.infer<typeof GrantCreditsRequestSchema>;

export const ConsumeCreditsRequestSchema = z.object({
  credits: z.number().int().min(1).max(1_000).default(1),
  reason: CreditReasonSchema.default('ai_narrative'),
  reference: z.string().max(200).optional(),
  idempotencyKey: z.string().max(200).optional(),
});
export type ConsumeCreditsRequest = z.infer<typeof ConsumeCreditsRequestSchema>;

export const BillingStatusResponseSchema = BillingStatusSchema;
export type BillingStatusResponse = z.infer<typeof BillingStatusResponseSchema>;
