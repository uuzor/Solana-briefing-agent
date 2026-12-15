import {
  BILLING_ENTITLEMENTS,
  BillingStatusSchema,
  type BillingPlan,
  type BillingStatus,
  type SubscriptionStatus,
} from '@tail-brief/shared';

export interface BillingSnapshot {
  plan: BillingPlan;
  status: SubscriptionStatus;
  creditsRemaining: number;
  creditsGranted: number;
  creditsUsed: number;
  periodStart: string | null;
  periodEnd: string | null;
  updatedAt: string;
}

export function defaultBillingSnapshot(): BillingSnapshot {
  return {
    plan: 'free',
    status: 'active',
    creditsRemaining: 0,
    creditsGranted: 0,
    creditsUsed: 0,
    periodStart: null,
    periodEnd: null,
    updatedAt: new Date().toISOString(),
  };
}

function effectiveStatus(
  status: SubscriptionStatus,
  periodEnd: string | null,
): SubscriptionStatus {
  if (status === 'active' && periodEnd && Date.parse(periodEnd) <= Date.now()) return 'expired';
  return status;
}

export function buildBillingStatus(snapshot: BillingSnapshot): BillingStatus {
  const status = effectiveStatus(snapshot.status, snapshot.periodEnd);
  const entitlements = BILLING_ENTITLEMENTS[snapshot.plan];
  const creditsRemaining = Math.max(0, Math.floor(snapshot.creditsRemaining));
  const active = status === 'active';

  return BillingStatusSchema.parse({
    plan: snapshot.plan,
    status,
    creditsRemaining,
    creditsGranted: Math.max(0, Math.floor(snapshot.creditsGranted)),
    creditsUsed: Math.max(0, Math.floor(snapshot.creditsUsed)),
    periodStart: snapshot.periodStart,
    periodEnd: snapshot.periodEnd,
    entitlements,
    canUseAiNarrative:
      active && snapshot.plan === 'pro' && entitlements.aiNarrative && creditsRemaining > 0,
    canGenerateBrief: active,
    updatedAt: snapshot.updatedAt,
  });
}
