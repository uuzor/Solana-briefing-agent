const test = require('node:test');
const assert = require('node:assert/strict');
const { AgentRunSchema, ProposalSchema } = require('../dist');

const base = {
  id: 'p1',
  title: 'Watch JUP',
  rationale: 'The window comparison is worth monitoring.',
  evidence: { resultId: 'r1', citationIds: ['c1'] },
  expiresAt: '2026-12-16T00:00:00.000Z',
};

test('accepts a typed alert proposal with a numeric threshold', () => {
  const result = ProposalSchema.safeParse({
    ...base,
    kind: 'create_alert',
    payload: { network: 'solana', address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', type: 'price_below', threshold: 0.4 },
  });
  assert.equal(result.success, true);
});

test('rejects a numeric alert proposal without a threshold', () => {
  const result = ProposalSchema.safeParse({
    ...base,
    kind: 'create_alert',
    payload: { network: 'solana', address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', type: 'price_below' },
  });
  assert.equal(result.success, false);
});

test('rejects a proposal without evidence citations', () => {
  const result = ProposalSchema.safeParse({
    ...base,
    evidence: { resultId: 'r1', citationIds: [] },
    kind: 'create_brief',
    payload: { kind: 'on_demand' },
  });
  assert.equal(result.success, false);
});

test('validates a persisted agent run with a typed UI spec', () => {
  const result = AgentRunSchema.safeParse({
    id: '11111111-1111-4111-8111-111111111111',
    userId: '22222222-2222-4222-8222-222222222222',
    prompt: 'Compare JUP windows',
    status: 'succeeded',
    prose: 'The card carries the numbers.',
    ui: { version: 'coindaytime.ui.v1', nodes: [{ type: 'trace', tools: ['compare_windows'], cached: 0 }] },
    proposals: [],
    steps: [],
    citations: [],
    toolCalls: 1,
    cached: 0,
    inputTokens: 10,
    outputTokens: 5,
    costUsd: 0,
    error: null,
    createdAt: '2026-12-15T00:00:00.000Z',
    updatedAt: '2026-12-15T00:00:01.000Z',
  });
  assert.equal(result.success, true);
});
