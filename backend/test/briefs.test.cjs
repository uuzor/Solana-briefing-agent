const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { BriefSchema } = require('@tail-brief/shared');
const { collectBrief } = require('../dist/services/briefs/collector.js');
const { createApp } = require('../dist/app.js');
const { JsonBriefStore } = require('../dist/store/jsonBriefStore.js');

const USER = '11111111-1111-4111-8111-111111111111';
const WALLET = '22222222-2222-4222-8222-222222222222';
const SOL = 'So11111111111111111111111111111111111111112';
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

function market(overrides) {
  return {
    id: 'coin',
    symbol: 'COIN',
    name: 'Coin',
    current_price: 1,
    market_cap: 1_000_000,
    total_volume: 100_000,
    price_change_percentage_24h: 1,
    ...overrides,
  };
}

function fakeCg() {
  return {
    sourceUrl(path, params = {}) {
      const url = new URL(`https://pro-api.coingecko.com/api/v3${path}`);
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
      }
      return url.toString();
    },
    async tokenInfo(_network, address) {
      const isSol = address === SOL;
      return {
        address,
        name: isSol ? 'Solana' : 'Jupiter',
        symbol: isSol ? 'SOL' : 'JUP',
        coingecko_coin_id: isSol ? 'solana' : 'jupiter-exchange-solana',
        gt_score: 90,
        gt_verified: true,
        mint_authority: 'no',
        freeze_authority: 'no',
        holders: { count: 1000, distribution_percentage: { top_10: '20' } },
        developer_holding_percentage: 1,
        categories: isSol ? ['Layer 1 (L1)'] : ['Decentralized Finance (DeFi)'],
        image: { large: null },
      };
    },
    async tokenPools(_network, address) {
      return [
        {
          attributes: {
            address: `pool-${address}`,
            name: 'Pool',
            reserve_in_usd: '250000',
            token_price_usd: '1',
          },
        },
      ];
    },
    async tokenPrice() {
      return {};
    },
    async coinsMarkets(params = {}) {
      if (params.ids) {
        return [
          market({
            id: 'solana',
            symbol: 'sol',
            name: 'Solana',
            current_price: 150,
            market_cap: 70_000_000_000,
            total_volume: 3_000_000_000,
            price_change_percentage_24h: -2,
          }),
          market({
            id: 'jupiter-exchange-solana',
            symbol: 'jup',
            name: 'Jupiter',
            current_price: 1.2,
            market_cap: 1_500_000_000,
            total_volume: 100_000_000,
            price_change_percentage_24h: 5,
          }),
        ];
      }
      if (params.category === 'artificial-intelligence') {
        return [
          market({
            id: 'fetch-ai',
            symbol: 'fet',
            name: 'Artificial Superintelligence Alliance',
            current_price: 2,
            price_change_percentage_24h: 7,
          }),
          market({
            id: 'render-token',
            symbol: 'rndr',
            name: 'Render',
            current_price: 5,
            price_change_percentage_24h: 3,
          }),
        ];
      }
      if (params.category === 'tokenized-stock') {
        return [
          market({
            id: 'nvidia-bstocks',
            symbol: 'nvdab',
            name: 'NVIDIA (bStocks Tokenized Stock)',
            current_price: 124.22,
            price_change_percentage_24h: -3.05,
            market_cap: 159_814_937,
            total_volume: 59_395_824,
          }),
          market({
            id: 'spacex-bstocks-tokenized-stock',
            symbol: 'spcxb',
            name: 'SpaceX (bStocks Tokenized Stock)',
            current_price: 146.44,
            price_change_percentage_24h: 0.93,
            market_cap: 123_201_272,
            total_volume: 23_267_986,
          }),
        ];
      }
      return [
        market({
          id: 'bitcoin',
          symbol: 'btc',
          name: 'Bitcoin',
          current_price: 100000,
          price_change_percentage_24h: 1.5,
        }),
      ];
    },
  };
}

function fakeDeps() {
  const snapshot = {
    walletId: WALLET,
    userId: USER,
    network: 'solana',
    address: 'WalletAddress111111111111111111111111111111',
    totalValueUsd: 10_000,
    change24hUsd: -200,
    change24hPct: -2,
    holdingsCount: 2,
    realizedPnlUsd: 100,
    unrealizedPnlUsd: 50,
    tokens: [
      {
        address: SOL,
        symbol: 'SOL',
        name: 'Solana',
        balance: 10,
        priceUsd: 150,
        valueUsd: 1_500,
        h24Pct: -2,
        sharePct: 15,
      },
      {
        address: JUP,
        symbol: 'JUP',
        name: 'Jupiter',
        balance: 1000,
        priceUsd: 1.2,
        valueUsd: 1_200,
        h24Pct: 5,
        sharePct: 12,
      },
    ],
    recentTrades: [],
    at: new Date().toISOString(),
  };

  const saved = [];
  const aiRuns = [];
  return {
    saved,
    aiRuns,
    deps: {
      cg: fakeCg(),
      store: {
        async findUserByApiKey(key) {
          if (key !== 'test-key') return undefined;
          return {
            id: USER,
            walletAddress: null,
            label: 'test',
            createdAt: new Date().toISOString(),
            lastSeenAt: new Date().toISOString(),
          };
        },
        async touchUser() {},
        async getUser() {
          return {
            id: USER,
            walletAddress: null,
            label: 'test',
            createdAt: new Date().toISOString(),
            lastSeenAt: new Date().toISOString(),
          };
        },
        async listWallets() {
          return [
            {
              id: WALLET,
              userId: USER,
              network: 'solana',
              address: snapshot.address,
              createdAt: new Date().toISOString(),
            },
          ];
        },
        async getWalletSnapshot() {
          return snapshot;
        },
        async setWalletSnapshot() {},
        async markWalletRefreshed() {},
        async listWatchlist() {
          return [
            {
              id: 'watch-1',
              userId: USER,
              network: 'solana',
              address: JUP,
              symbol: 'JUP',
              name: 'Jupiter',
              createdAt: new Date().toISOString(),
            },
          ];
        },
      },
      briefs: {
        async getInterestProfile() {
          return {
            preferences: {
              timezone: 'UTC',
              language: 'en',
              briefFrequency: 'daily',
              maxItems: 8,
              riskAppetite: 'balanced',
            },
            interests: [
              {
                tagId: 'sector:ai',
                weight: 0.9,
                source: 'declared',
                tag: { id: 'sector:ai', kind: 'sector', label: 'AI' },
              },
            ],
            tokens: [],
            exclusions: [],
          };
        },
        async saveBrief(brief) {
          saved.push(brief);
        },
        async getLatestBrief() {
          return saved[0];
        },
        async getBrief(_userId, id) {
          return saved.find((brief) => brief.id === id);
        },
        async listBriefs() {
          return saved;
        },
        async updateBriefNarrative(_userId, id, input) {
          const brief = saved.find((item) => item.id === id);
          if (!brief) return undefined;
          Object.assign(brief, {
            narrative: input.narrative,
            model: input.model ?? brief.model,
            promptVersion: input.promptVersion ?? brief.promptVersion,
            updatedAt: new Date().toISOString(),
          });
          return brief;
        },
        async saveAiRun(run) {
          aiRuns.push(run);
        },
      },
    },
  };
}

test('collector builds a fully cited brief from wallet, watchlist, and interests', async () => {
  const { deps, saved } = fakeDeps();
  const brief = await collectBrief(deps, USER, { kind: 'on_demand' });

  const parsed = BriefSchema.safeParse(brief);
  assert.equal(parsed.success, true, JSON.stringify(parsed.success ? null : parsed.error.issues));

  const citationIds = new Set(brief.citations.map((citation) => citation.id));
  const metricIds = new Set(brief.metrics.map((metric) => metric.id));
  for (const metric of brief.metrics) assert.equal(citationIds.has(metric.citationId), true);
  for (const section of brief.sections) {
    for (const item of section.items) {
      assert.equal(item.metricIds.length > 0, true);
      assert.equal(item.citationIds.length > 0, true);
      for (const id of item.metricIds) assert.equal(metricIds.has(id), true);
      for (const id of item.citationIds) assert.equal(citationIds.has(id), true);
    }
  }

  const types = brief.sections.map((section) => section.type);
  assert.deepEqual(types, ['wallet', 'movers', 'interests', 'rwa', 'safety', 'discovery']);
  const rwa = brief.sections.find((section) => section.type === 'rwa');
  assert.equal(rwa.items.length > 0, true);
  assert.equal(
    brief.citations.some(
      (citation) =>
        citation.endpoint === '/coins/markets' && citation.params.category === 'tokenized-stock',
    ),
    true,
  );
  assert.equal(brief.wallet.totalValueUsd, 10_000);
  assert.equal(brief.personalization.source, 'declared');
  assert.match(brief.summary, /Your wallet is down/);
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0], brief);
});

test('collector honors token exclusions and still returns a valid brief', async () => {
  const { deps } = fakeDeps();
  deps.briefs.getInterestProfile = async () => ({
    preferences: {
      timezone: 'UTC',
      language: 'en',
      briefFrequency: 'daily',
      maxItems: 8,
      riskAppetite: 'balanced',
    },
    interests: [],
    tokens: [],
    exclusions: [{ kind: 'token', value: JUP }],
  });

  const brief = await collectBrief(deps, USER, { kind: 'on_demand' });
  assert.equal(BriefSchema.safeParse(brief).success, true);
  const addresses = brief.sections.flatMap((section) => section.items.map((item) => item.address));
  assert.equal(addresses.includes(JUP), false);
});


test('POST /briefs is authenticated, persists, and is readable', async () => {
  const { deps, saved, aiRuns } = fakeDeps();
  const app = createApp({
    store: deps.store,
    briefs: deps.briefs,
    billing: {},
    cg: deps.cg,
    fcm: {},
    history: {},
    realtime: null,
    storeKind: 'json',
    pushMode: 'dry-run',
  });
  const server = app.listen(0);
  const port = server.address().port;
  try {
    const unauthorized = await fetch(`http://127.0.0.1:${port}/briefs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'on_demand' }),
    });
    assert.equal(unauthorized.status, 401);

    const response = await fetch(`http://127.0.0.1:${port}/briefs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': 'test-key' },
      body: JSON.stringify({ kind: 'on_demand' }),
    });
    assert.equal(response.status, 201);
    const brief = await response.json();
    assert.equal(BriefSchema.safeParse(brief).success, true);
    assert.equal(saved.length, 1);

    const latest = await fetch(`http://127.0.0.1:${port}/briefs/latest`, {
      headers: { 'x-api-key': 'test-key' },
    });
    assert.equal(latest.status, 200);
    const latestBrief = await latest.json();
    assert.equal(latestBrief.id, brief.id);

    const metricId = brief.metrics[0].id;
    const narrativeResponse = await fetch(
      `http://127.0.0.1:${port}/briefs/${brief.id}/narrative`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', 'x-api-key': 'test-key' },
        body: JSON.stringify({
          summary: 'Your cited brief is ready.',
          items: [{ metricId, why: 'This item is cited below.' }],
          provider: 'test',
          model: 'test-model',
          promptVersion: 'v1',
          usage: { inputTokens: 10, outputTokens: 5, latencyMs: 20 },
          status: 'succeeded',
        }),
      },
    );
    assert.equal(narrativeResponse.status, 200);
    const narrated = await narrativeResponse.json();
    assert.equal(narrated.brief.narrative.summary, 'Your cited brief is ready.');
    assert.equal(narrated.aiRun.status, 'succeeded');
    assert.equal(aiRuns.length, 1);
    assert.equal(BriefSchema.safeParse(narrated.brief).success, true);

    const badNarrative = await fetch(
      `http://127.0.0.1:${port}/briefs/${brief.id}/narrative`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', 'x-api-key': 'test-key' },
        body: JSON.stringify({
          summary: 'This contains 42 digits.',
          items: [],
        }),
      },
    );
    assert.equal(badNarrative.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});


test('JSON brief store persists narrative and AI run metadata', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tail-brief-'));
  try {
    const now = new Date().toISOString();
    const brief = {
      id: '33333333-3333-4333-8333-333333333333',
      userId: USER,
      kind: 'on_demand',
      status: 'ready',
      asOf: now,
      generatedAt: now,
      summary: 'Cited brief',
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
        { id: 'c1', endpoint: '/coins/markets', params: {}, fetchedAt: now },
      ],
      attribution: 'Data by CoinGecko API',
      visibility: 'private',
      createdAt: now,
      updatedAt: now,
    };

    const store = new JsonBriefStore(dir);
    await store.saveBrief(brief);
    const updated = await store.updateBriefNarrative(USER, brief.id, {
      narrative: {
        summary: 'Your cited brief is ready.',
        items: [{ metricId: 'm1', why: 'A cited move changed this position.' }],
      },
      model: 'test-model',
      promptVersion: 'v1',
    });
    assert.equal(updated.narrative.summary, 'Your cited brief is ready.');
    assert.equal(updated.model, 'test-model');

    await store.saveAiRun({
      id: '44444444-4444-4444-8444-444444444444',
      briefId: brief.id,
      userId: USER,
      provider: 'test',
      model: 'test-model',
      status: 'succeeded',
      createdAt: now,
    });

    const reopened = new JsonBriefStore(dir);
    const loaded = await reopened.getBrief(USER, brief.id);
    assert.equal(loaded.narrative.summary, 'Your cited brief is ready.');
    const runs = JSON.parse(fs.readFileSync(path.join(dir, 'ai-runs.json'), 'utf8'));
    assert.equal(runs.length, 1);
    assert.equal(runs[0].status, 'succeeded');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
