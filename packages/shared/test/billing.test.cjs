const test = require('node:test');
const assert = require('node:assert/strict');
const {
  BILLING_ENTITLEMENTS,
  BillingPlanSchema,
  BillingStatusSchema,
  ConsumeCreditsRequestSchema,
  GrantCreditsRequestSchema,
  PRO_PLAN_CREDITS,
} = require('../dist');

const now = new Date().toISOString();

test('accepts a free billing status', () => {
  const result = BillingStatusSchema.safeParse({
    plan: 'free',
    status: 'active',
    creditsRemaining: 0,
    creditsGranted: 0,
    creditsUsed: 0,
    periodStart: null,
    periodEnd: null,
    entitlements: BILLING_ENTITLEMENTS.free,
    canUseAiNarrative: false,
    canGenerateBrief: true,
    updatedAt: now,
  });
  assert.equal(result.success, true, result.success ? '' : result.error.message);
});

test('rejects negative credit balances', () => {
  const result = BillingStatusSchema.safeParse({
    plan: 'pro',
    status: 'active',
    creditsRemaining: -1,
    creditsGranted: 10,
    creditsUsed: 11,
    periodStart: now,
    periodEnd: now,
    entitlements: BILLING_ENTITLEMENTS.pro,
    canUseAiNarrative: false,
    canGenerateBrief: true,
    updatedAt: now,
  });
  assert.equal(result.success, false);
});

test('defaults an admin grant to a Pro-sized credit pack', () => {
  const result = GrantCreditsRequestSchema.parse({});
  assert.equal(result.credits, PRO_PLAN_CREDITS);
  assert.equal(result.reason, 'admin_grant');
  assert.equal(result.plan, undefined);
});

test('defaults a consume request to one AI narrative credit', () => {
  const result = ConsumeCreditsRequestSchema.parse({});
  assert.equal(result.credits, 1);
  assert.equal(result.reason, 'ai_narrative');
});

test('keeps Pro entitlements ahead of Free', () => {
  assert.equal(BILLING_ENTITLEMENTS.free.aiNarrative, false);
  assert.equal(BILLING_ENTITLEMENTS.pro.aiNarrative, true);
  assert.equal(BILLING_ENTITLEMENTS.pro.realtimeAlerts, true);
  assert.ok(BILLING_ENTITLEMENTS.pro.maxWallets > BILLING_ENTITLEMENTS.free.maxWallets);
  assert.equal(BillingPlanSchema.safeParse('pro').success, true);
});
