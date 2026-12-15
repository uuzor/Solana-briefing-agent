process.env.BILLING_ADMIN_SECRET = 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../dist/app.js');
const { JsonBillingStore } = require('../dist/store/jsonBillingStore.js');

const USER = '11111111-1111-4111-8111-111111111111';

function fakeStore() {
  const user = {
    id: USER,
    walletAddress: null,
    label: 'test',
    createdAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
  };
  return {
    async findUserByApiKey(key) {
      return key === 'test-key' ? user : undefined;
    },
    async touchUser() {},
    async getUser() {
      return user;
    },
  };
}

async function withServer(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tail-brief-billing-api-'));
  const billing = new JsonBillingStore(dir);
  const app = createApp({
    store: fakeStore(),
    billing,
    briefs: {},
    cg: {},
    fcm: {},
    history: {},
    realtime: null,
    storeKind: 'json',
    pushMode: 'dry-run',
  });
  const server = app.listen(0);
  const port = server.address().port;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('billing status, admin grant, idempotent consume, and ledger', async () => {
  await withServer(async (base) => {
    const headers = { 'content-type': 'application/json', 'x-api-key': 'test-key' };

    const initial = await fetch(`${base}/billing/status`, { headers });
    assert.equal(initial.status, 200);
    const initialBody = await initial.json();
    assert.equal(initialBody.plan, 'free');
    assert.equal(initialBody.creditsRemaining, 0);

    const unauthorizedGrant = await fetch(`${base}/billing/grant`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ plan: 'pro' }),
    });
    assert.equal(unauthorizedGrant.status, 401);

    const grant = await fetch(`${base}/billing/grant`, {
      method: 'POST',
      headers: { ...headers, 'x-billing-admin-secret': 'test-secret' },
      body: JSON.stringify({ plan: 'pro' }),
    });
    assert.equal(grant.status, 201);
    const granted = await grant.json();
    assert.equal(granted.plan, 'pro');
    assert.equal(granted.creditsRemaining, 100);
    assert.equal(granted.canUseAiNarrative, true);

    const consume = await fetch(`${base}/billing/consume`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ idempotencyKey: 'brief-1', reference: 'brief-1' }),
    });
    assert.equal(consume.status, 200);
    assert.equal((await consume.json()).creditsRemaining, 99);

    const replay = await fetch(`${base}/billing/consume`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ idempotencyKey: 'brief-1', reference: 'brief-1' }),
    });
    assert.equal((await replay.json()).creditsRemaining, 99);

    const ledger = await fetch(`${base}/billing/ledger`, { headers });
    assert.equal(ledger.status, 200);
    assert.equal((await ledger.json()).items.length, 2);
  });
});
