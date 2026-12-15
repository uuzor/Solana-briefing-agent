const test = require('node:test');
const assert = require('node:assert/strict');
const {
  TimeWindowSchema,
  WindowComparisonRequestSchema,
  StrategyRuleSchema,
  canonicalRequest,
  ANALYTICS_ENGINE_VERSION,
} = require('../dist');

test('accepts a window that crosses midnight', () => {
  const result = TimeWindowSchema.safeParse({ startMinute: 1320, endMinute: 120 });
  assert.equal(result.success, true);
});

test('accepts endMinute=1440 and rejects zero-length windows', () => {
  assert.equal(TimeWindowSchema.safeParse({ startMinute: 0, endMinute: 1440 }).success, true);
  assert.equal(TimeWindowSchema.safeParse({ startMinute: 600, endMinute: 600 }).success, false);
});

test('rejects minutes outside the day', () => {
  assert.equal(TimeWindowSchema.safeParse({ startMinute: -1, endMinute: 60 }).success, false);
  assert.equal(TimeWindowSchema.safeParse({ startMinute: 0, endMinute: 1441 }).success, false);
});

test('parses a two-window comparison request with defaults', () => {
  const result = WindowComparisonRequestSchema.parse({
    address: 'So11111111111111111111111111111111111111112',
    from: '2025-01-01T00:00:00.000Z',
    to: '2025-04-01T00:00:00.000Z',
    windowA: { startMinute: 240, endMinute: 540 },
    windowB: { startMinute: 1080, endMinute: 1260 },
  });
  assert.equal(result.network, 'solana');
  assert.equal(result.timeframe, 'hour');
  assert.deepEqual(result.metrics, ['return']);
});

test('parses the user example strategy rule', () => {
  const result = StrategyRuleSchema.parse({
    address: 'So11111111111111111111111111111111111111112',
    condition: { type: 'price_compare', atMinute: 960, vsMinute: 540, operator: '<' },
    action: { side: 'long', leverage: 3, holdMinutes: 60 },
    capitalUsd: 1000,
    from: '2025-01-01T00:00:00.000Z',
    to: '2025-04-01T00:00:00.000Z',
  });
  assert.equal(result.action.leverage, 3);
  assert.equal(result.action.feeBps, 10);
  assert.equal(result.condition.offsetPct, 0);
});

test('canonical requests are order-independent', () => {
  const a = canonicalRequest({ b: 2, a: 1 });
  const b = canonicalRequest({ a: 1, b: 2 });
  assert.equal(a, b);
  assert.ok(ANALYTICS_ENGINE_VERSION.length > 0);
});
