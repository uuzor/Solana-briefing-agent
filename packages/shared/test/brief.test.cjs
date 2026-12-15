const test = require('node:test');
const assert = require('node:assert/strict');
const { BriefSchema, BriefNarrativeSchema } = require('../dist');

const now = new Date().toISOString();

const validBrief = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222',
  kind: 'daily',
  status: 'ready',
  asOf: now,
  generatedAt: now,
  wallet: {
    network: 'solana',
    address: 'So11111111111111111111111111111111111111112',
    totalValueUsd: 100,
    change24hUsd: 1,
    change24hPct: 1,
  },
  summary: 'SOL led the wallet',
  sections: [
    {
      type: 'movers',
      title: 'Movers',
      items: [{ id: 'i1', title: 'SOL', metricIds: ['m1'], citationIds: ['c1'] }],
    },
  ],
  metrics: [
    {
      id: 'm1',
      kind: 'change',
      label: '24h change',
      value: 3.2,
      unit: 'pct',
      citationId: 'c1',
      asOf: now,
    },
  ],
  citations: [
    {
      id: 'c1',
      endpoint: '/coins/markets',
      params: { vs_currency: 'usd' },
      fetchedAt: now,
    },
  ],
  createdAt: now,
  updatedAt: now,
};

test('accepts a fully cited brief', () => {
  const result = BriefSchema.safeParse(validBrief);
  assert.equal(result.success, true, result.success ? '' : result.error.message);
});

test('rejects a metric whose citation is missing', () => {
  const result = BriefSchema.safeParse({ ...validBrief, citations: [] });
  assert.equal(result.success, false);
  assert.match(result.error.issues[0].message, /Unknown citation/);
});

test('rejects a brief item whose metric is missing', () => {
  const result = BriefSchema.safeParse({
    ...validBrief,
    metrics: [],
    citations: [],
  });
  assert.equal(result.success, false);
  assert.match(result.error.issues[0].message, /Unknown metric/);
});

test('accepts narrative prose with no digits', () => {
  const result = BriefNarrativeSchema.safeParse({
    summary: 'Solana led the move',
    items: [{ metricId: 'm1', why: 'after the latest headline' }],
  });
  assert.equal(result.success, true);
});

test('rejects narrative prose that contains digits', () => {
  const result = BriefNarrativeSchema.safeParse({
    summary: 'SOL moved 3.2%',
    items: [],
  });
  assert.equal(result.success, false);
  assert.match(result.error.issues[0].message, /must not contain digits/);
});

test('requires the items array for structured-output compatibility', () => {
  const result = BriefNarrativeSchema.safeParse({ summary: 'Solana led the move' });
  assert.equal(result.success, false);
});


test('rejects a narrative whose metric id is missing from the brief', () => {
  const result = BriefSchema.safeParse({
    ...validBrief,
    narrative: {
      summary: 'Cited prose only',
      items: [{ metricId: 'missing', why: 'This points at nothing' }],
    },
  });
  assert.equal(result.success, false);
  assert.match(result.error.issues[0].message, /Unknown metric/);
});
