const test = require('node:test');
const assert = require('node:assert/strict');
const { compareWindows } = require('../dist/services/analytics/comparison.js');
const { runStrategy } = require('../dist/services/analytics/strategy.js');
const { bucketByLocalDay, aggregateWindow } = require('../dist/services/analytics/buckets.js');

const address = 'So11111111111111111111111111111111111111112';
const start = Date.UTC(2025, 0, 1, 0, 0, 0) / 1000;

function makeCandles(days = 10) {
  const candles = [];
  for (let d = 0; d < days; d += 1) {
    for (let h = 0; h < 24; h += 1) {
      let open = 100;
      let close = 100;
      if (h >= 4 && h <= 8) {
        open = 100 + (h - 4) * 0.2;
        close = 100 + (h - 3) * 0.2;
      } else if (h >= 18 && h <= 20) {
        open = 100 - (h - 18) * 0.333;
        close = 100 - (h - 17) * 0.333;
      } else if (h === 16) {
        open = 99.5;
        close = 99;
      } else if (h === 17) {
        open = 100;
        close = 102;
      }
      candles.push({
        ts: start + d * 86400 + h * 3600,
        time: new Date((start + d * 86400 + h * 3600) * 1000).toISOString(),
        open,
        high: Math.max(open, close) + 0.1,
        low: Math.min(open, close) - 0.1,
        close,
        volume: 1000,
      });
    }
  }
  return candles;
}

function fakeCtx(candles) {
  const points = candles.map((c) => [c.ts, c.open, c.high, c.low, c.close, c.volume]);
  const series = {
    kind: 'ohlcv',
    network: 'solana',
    subject: address,
    interval: 'hour',
    fields: ['open', 'high', 'low', 'close', 'volume'],
    points,
    segments: [{ from: candles[0].ts, to: candles[candles.length - 1].ts }],
    updatedAt: new Date().toISOString(),
    sourceEndpoint: '/onchain/networks/solana/tokens/So11111111111111111111111111111111111111112/ohlcv/hour',
  };
  const history = {
    getSeries: () => series,
    getPoints: () => points,
    markCovered: () => series,
    merge: () => series,
    stats: () => ({ series: 1, points: points.length, bytes: 1 }),
  };
  return { cg: {}, history };
}

const request = {
  network: 'solana',
  address,
  from: '2025-01-01T00:00:00.000Z',
  to: '2025-01-10T23:00:00.000Z',
  timeframe: 'hour',
  tz: 'UTC',
  windowA: { startMinute: 240, endMinute: 540, label: 'A' },
  windowB: { startMinute: 1080, endMinute: 1260, label: 'B' },
  metrics: ['return'],
  refresh: false,
};

test('bucket windows use local hours and exclude incomplete days', () => {
  const candles = makeCandles(2);
  const days = bucketByLocalDay(candles, 'UTC');
  assert.equal(days.size, 2);
  const a = aggregateWindow(days.get('2025-01-01'), request.windowA, 'UTC', 'hour');
  assert.equal(a.complete, true);
  assert.ok(a.returnPct > 0.9 && a.returnPct < 1.1);
});

test('window comparison is consistent on synthetic data', async () => {
  const result = await compareWindows(fakeCtx(makeCandles(10)), request, {
    state: 'miss',
    cachedAt: null,
    key: 'test',
  });
  assert.equal(result.a.days, 10);
  assert.equal(result.b.days, 10);
  assert.equal(result.a.consistencyScorePct, 100);
  assert.ok(result.deltaPct > 1.5);
  assert.equal(result.daily.length, 10);
  assert.equal(result.citations.length, 1);
  assert.equal(result.dataQuality.excludedDays, 0);
});

test('strategy enters at the next candle open and produces one trade per day', async () => {
  const rule = {
    network: 'solana',
    address,
    condition: { type: 'price_compare', atMinute: 960, vsMinute: 540, operator: '<', offsetPct: 0 },
    action: {
      side: 'long',
      leverage: 3,
      holdMinutes: 60,
      stopLossPct: null,
      takeProfitPct: null,
      feeBps: 10,
      slippageBps: 10,
      maintenanceMarginPct: 0.5,
    },
    capitalUsd: 1000,
    from: '2025-01-01T00:00:00.000Z',
    to: '2025-01-10T23:00:00.000Z',
    tz: 'UTC',
    timeframe: 'hour',
    refresh: false,
  };
  const result = await runStrategy(fakeCtx(makeCandles(10)), rule, {
    state: 'miss',
    cachedAt: null,
    key: 'test',
  });
  assert.equal(result.trades.length, 10);
  assert.equal(result.trades[0].entryAt, '2025-01-01T17:00:00.000Z');
  assert.ok(result.trades[0].entryPrice > 100);
  assert.ok(result.summary.finalEquityUsd > 1000);
  assert.equal(result.caveats.length, 4);
});
