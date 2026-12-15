const test = require('node:test');
const assert = require('node:assert/strict');

process.env.OPENROUTER = process.env.OPENROUTER || 'test-key';

const { runAgent } = require('../dist/services/agent/runtime.js');
const { recordMonitorRun } = require('../dist/services/agent/monitor.js');

const citation = {
  id: 'citation-1',
  endpoint: '/onchain/networks/solana/tokens/mint/ohlcv/hour',
  params: { from: '2026-01-01T00:00:00.000Z' },
  fetchedAt: '2026-01-02T00:00:00.000Z',
};

const brief = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'on_demand',
  status: 'ready',
  asOf: '2026-01-02T00:00:00.000Z',
  generatedAt: '2026-01-02T00:00:00.000Z',
  summary: 'A cited brief.',
  sections: [],
  metrics: [],
  citations: [citation],
  attribution: 'Data by CoinGecko API',
};

function fakeCtx() {
  const runs = [];
  const calls = [];
  return {
    runs,
    calls,
    ctx: {
      analytics: {
        saveAgentRun: async (run) => {
          runs.push(run);
          return run;
        },
      },
      briefs: {
        getLatestBrief: async () => brief,
      },
      store: new Proxy({}, { get: () => () => { throw new Error('agent must not mutate store'); } }),
      cg: {},
    },
  };
}

function response(message, usage = { prompt_tokens: 10, completion_tokens: 5 }) {
  return {
    ok: true,
    json: async () => ({ choices: [{ message }], usage }),
  };
}

test('agent run gathers a brief, emits a proposal, and never mutates state', async () => {
  const { ctx, runs, calls } = fakeCtx();
  const queue = [
    response({
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'get_latest_brief', arguments: '{}' } }],
    }),
    response({
      role: 'assistant',
      content: null,
      tool_calls: [
        {
          id: 'call_2',
          type: 'function',
          function: {
            name: 'propose_brief',
            arguments: JSON.stringify({ title: 'Refresh the brief', rationale: 'The brief is stale.' }),
          },
        },
      ],
    }),
    response({ role: 'assistant', content: 'I prepared a cited brief proposal.' }),
  ];
  global.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return queue.shift();
  };

  const run = await runAgent(ctx, '22222222-2222-4222-8222-222222222222', { prompt: 'Refresh my brief' });

  assert.equal(run.status, 'succeeded');
  assert.equal(run.proposals.length, 1);
  assert.equal(run.proposals[0].kind, 'create_brief');
  assert.equal(run.proposals[0].evidence.citationIds[0], citation.id);
  assert.equal(run.steps.length, 2);
  assert.equal(run.toolCalls, 2);
  assert.ok(runs.length >= 2, 'run is persisted before and after execution');
  assert.ok(run.ui.nodes.some((node) => node.type === 'artifact' && node.kind === 'brief'));
  assert.ok(run.ui.nodes.some((node) => node.type === 'proposal'));
  assert.equal(calls.length, 3);
});

test('monitor run creates a brief proposal and cites the alert', async () => {
  const { ctx, runs } = fakeCtx();
  const alert = {
    id: 'alert-1',
    userId: '22222222-2222-4222-8222-222222222222',
    network: 'solana',
    address: 'mint-address',
    symbol: 'JUP',
    type: 'price_below',
    threshold: 1,
    deviceToken: 'device-token',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const snapshot = {
    network: 'solana',
    address: 'mint-address',
    mintAuthority: false,
    freezeAuthority: false,
    top10Pct: 10,
    liquidityUsd: 1000,
    priceUsd: 0.5,
    holdersCount: 10,
    at: '2026-01-02T00:00:00.000Z',
  };

  const run = await recordMonitorRun(ctx, alert, snapshot, { title: 'JUP below target', body: 'Price crossed.' });

  assert.equal(run.proposals.length, 1);
  assert.equal(run.proposals[0].kind, 'create_brief');
  assert.equal(run.proposals[0].evidence.resultId, 'alert:alert-1');
  assert.equal(runs.length, 1);
  assert.ok(run.ui.nodes.some((node) => node.type === 'proposal'));
});
