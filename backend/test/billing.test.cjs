const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { BillingStatusSchema } = require('@tail-brief/shared');
const { JsonBillingStore } = require('../dist/store/jsonBillingStore.js');

const USER = '11111111-1111-4111-8111-111111111111';

async function withStore(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tail-brief-billing-'));
  try {
    return await fn(new JsonBillingStore(dir), dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('starts free with no credits', async () => {
  await withStore(async (store) => {
    const status = await store.getStatus(USER);
    assert.equal(BillingStatusSchema.safeParse(status).success, true);
    assert.equal(status.plan, 'free');
    assert.equal(status.creditsRemaining, 0);
    assert.equal(status.canUseAiNarrative, false);
    assert.equal(status.canGenerateBrief, true);
  });
});

test('grants Pro credits idempotently and consumes one credit once', async () => {
  await withStore(async (store, dir) => {
    const granted = await store.grantCredits(USER, {
      credits: 100,
      reason: 'pro_purchase',
      plan: 'pro',
      periodDays: 30,
      idempotencyKey: 'purchase-1',
    });
    assert.equal(BillingStatusSchema.safeParse(granted).success, true);
    assert.equal(granted.plan, 'pro');
    assert.equal(granted.status, 'active');
    assert.equal(granted.creditsRemaining, 100);
    assert.equal(granted.creditsGranted, 100);
    assert.equal(granted.canUseAiNarrative, true);
    assert.ok(granted.periodEnd);

    const replay = await store.grantCredits(USER, {
      credits: 100,
      reason: 'pro_purchase',
      plan: 'pro',
      periodDays: 30,
      idempotencyKey: 'purchase-1',
    });
    assert.equal(replay.creditsRemaining, 100);

    const consumed = await store.consumeCredits(USER, {
      credits: 1,
      reason: 'ai_narrative',
      reference: 'brief-1',
      idempotencyKey: 'brief-1',
    });
    assert.equal(consumed.creditsRemaining, 99);
    assert.equal(consumed.creditsUsed, 1);

    const consumeReplay = await store.consumeCredits(USER, {
      credits: 1,
      reason: 'ai_narrative',
      reference: 'brief-1',
      idempotencyKey: 'brief-1',
    });
    assert.equal(consumeReplay.creditsRemaining, 99);

    const ledger = await store.getLedger(USER);
    assert.equal(ledger.length, 2);
    assert.deepEqual(
      ledger.map((entry) => entry.delta).sort((a, b) => a - b),
      [-1, 100],
    );
    assert.equal(fs.existsSync(path.join(dir, 'billing.json')), true);
  });
});

test('rejects a consume that exceeds the balance', async () => {
  await withStore(async (store) => {
    await store.grantCredits(USER, {
      credits: 2,
      reason: 'admin_grant',
      plan: 'pro',
      periodDays: 30,
    });

    await assert.rejects(
      () =>
        store.consumeCredits(USER, {
          credits: 3,
          reason: 'ai_narrative',
          idempotencyKey: 'too-many',
        }),
      (err) => {
        assert.equal(err.status, 402);
        assert.equal(err.code, 'insufficient_credits');
        return true;
      },
    );

    const status = await store.getStatus(USER);
    assert.equal(status.creditsRemaining, 2);
    assert.equal((await store.getLedger(USER)).length, 1);
  });
});
