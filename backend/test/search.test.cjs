const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../dist/app.js');
const { resolveCoinAddress } = require('../dist/services/search.js');

function fakeCg() {
  return {
    sourceUrl(path, params = {}) {
      const url = new URL(`https://pro-api.coingecko.com/api/v3${path}`);
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
      }
      return url.toString();
    },
    async searchCoins() {
      return [
        {
          id: 'solana',
          name: 'Solana',
          symbol: 'SOL',
          market_cap_rank: 5,
          thumb: 'https://img.example/sol-thumb.png',
          large: 'https://img.example/sol-large.png',
        },
        {
          id: 'solana-name-service',
          name: 'Solana Name Service',
          symbol: 'SNS',
          market_cap_rank: 400,
          thumb: 'https://img.example/sns-thumb.png',
          large: 'https://img.example/sns-large.png',
        },
      ];
    },
    async coinsMarkets() {
      return [
        {
          id: 'solana',
          symbol: 'sol',
          name: 'Solana',
          current_price: 150.2,
          market_cap: 70_000_000_000,
          market_cap_rank: 5,
          price_change_percentage_24h: -2.1,
          image: 'https://img.example/sol-market.png',
        },
        {
          id: 'solana-name-service',
          symbol: 'sns',
          name: 'Solana Name Service',
          current_price: 0.02,
          market_cap: 20_000_000,
          market_cap_rank: 400,
          price_change_percentage_24h: 4.5,
          image: 'https://img.example/sns-market.png',
        },
      ];
    },
    async coinDetail(id) {
      if (id === 'solana') {
        return {
          id,
          symbol: 'sol',
          name: 'Solana',
          image: { large: 'https://img.example/sol-large.png' },
          platforms: { solana: 'So11111111111111111111111111111111111111112' },
        };
      }
      return {
        id,
        symbol: 'sns',
        name: 'Solana Name Service',
        image: { large: 'https://img.example/sns-large.png' },
        platforms: {},
      };
    },
  };
}

async function withServer(fn) {
  const app = createApp({
    store: {},
    briefs: {},
    billing: {},
    cg: fakeCg(),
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
  }
}

test('GET /search ranks the exact symbol first and returns icons and prices', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/search?symbol=sol`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.symbol, 'SOL');
    assert.equal(body.count, 2);
    assert.equal(body.bestMatch.id, 'solana');
    assert.equal(body.bestMatch.match, 'symbol');
    assert.equal(body.bestMatch.image, 'https://img.example/sol-market.png');
    assert.equal(body.bestMatch.priceUsd, 150.2);
    assert.equal(body.bestMatch.change24hPct, -2.1);
    assert.equal(body.items[0].id, 'solana');
    assert.match(body.sources[0].endpoint, /\/search\?query=sol/);
  });
});

test('GET /search accepts q and rejects an empty query', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/search?q=solana&limit=1`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.count, 1);
    assert.equal(body.query, 'solana');

    const empty = await fetch(`${base}/search`);
    assert.equal(empty.status, 400);
    assert.equal((await empty.json()).error.code, 'validation_error');
  });
});

test('resolveCoinAddress maps an exact ticker to its Solana mint', async () => {
  const resolved = await resolveCoinAddress(fakeCg(), { symbol: 'SOL' });
  assert.equal(resolved.id, 'solana');
  assert.equal(resolved.symbol, 'sol');
  assert.equal(resolved.address, 'So11111111111111111111111111111111111111112');
  assert.equal(resolved.image, 'https://img.example/sol-large.png');
});

test('POST /watchlist accepts a symbol and resolves its Solana address', async () => {
  const added = [];
  const user = {
    id: '11111111-1111-4111-8111-111111111111',
    walletAddress: null,
    label: 'test',
    createdAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
  };
  const app = createApp({
    store: {
      async findUserByApiKey(key) {
        return key === 'test-key' ? user : undefined;
      },
      async touchUser() {},
      async addWatchlistItem(userId, input) {
        const item = { id: 'watch-1', userId, createdAt: new Date().toISOString(), ...input };
        added.push(item);
        return item;
      },
    },
    briefs: {},
    billing: {},
    cg: fakeCg(),
    fcm: {},
    history: {},
    realtime: null,
    storeKind: 'json',
    pushMode: 'dry-run',
  });
  const server = app.listen(0);
  const port = server.address().port;
  try {
    const response = await fetch(`http://127.0.0.1:${port}/watchlist`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': 'test-key' },
      body: JSON.stringify({ symbol: 'SOL' }),
    });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.item.address, 'So11111111111111111111111111111111111111112');
    assert.equal(body.item.symbol, 'sol');
    assert.equal(body.item.name, 'Solana');
    assert.equal(added.length, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
