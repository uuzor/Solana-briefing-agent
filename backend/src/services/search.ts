import type { CoinGeckoClient } from '../coingecko/client';
import type { GeckoMarketCoin, GeckoSearchCoin } from '../coingecko/types';
import { AppError } from '../lib/errors';

export type CoinSearchMatch = 'symbol' | 'name' | 'fuzzy';

export interface CoinSearchItem {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  marketCapRank: number | null;
  priceUsd: number | null;
  change24hPct: number | null;
  marketCapUsd: number | null;
  match: CoinSearchMatch;
}

export interface CoinSearchResult {
  query: string | null;
  symbol: string | null;
  count: number;
  bestMatch: CoinSearchItem | null;
  items: CoinSearchItem[];
  asOf: string;
  attribution: string;
  sources: Array<{ endpoint: string; fetchedAt: string }>;
}

function num(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function rank(coin: GeckoSearchCoin, term: string, symbol: string | null): number {
  const coinSymbol = coin.symbol.toUpperCase();
  if (symbol && coinSymbol === symbol) return 0;
  if (coinSymbol === term.toUpperCase()) return 1;
  if (coinSymbol.startsWith(term.toUpperCase())) return 2;
  if (coin.name.toUpperCase().startsWith(term.toUpperCase())) return 3;
  return 4;
}

function matchKind(coin: GeckoSearchCoin, term: string, symbol: string | null): CoinSearchMatch {
  const coinSymbol = coin.symbol.toUpperCase();
  if ((symbol && coinSymbol === symbol) || coinSymbol === term.toUpperCase()) return 'symbol';
  if (coin.name.toUpperCase().includes(term.toUpperCase())) return 'name';
  return 'fuzzy';
}

export async function searchCoins(
  cg: CoinGeckoClient,
  opts: { q?: string; query?: string; symbol?: string; limit?: number },
): Promise<CoinSearchResult> {
  const term = (opts.symbol ?? opts.query ?? opts.q ?? '').trim();
  const symbol = opts.symbol ? opts.symbol.trim().toUpperCase() : null;
  const limit = opts.limit ?? 10;
  const asOf = new Date().toISOString();

  const coins = await cg.searchCoins(term);
  const ranked = [...coins]
    .sort((a, b) => {
      const byRank = rank(a, term, symbol) - rank(b, term, symbol);
      if (byRank !== 0) return byRank;
      const aCap = a.market_cap_rank ?? Number.MAX_SAFE_INTEGER;
      const bCap = b.market_cap_rank ?? Number.MAX_SAFE_INTEGER;
      if (aCap !== bCap) return aCap - bCap;
      return a.name.localeCompare(b.name);
    })
    .slice(0, limit);

  let markets: GeckoMarketCoin[] = [];
  if (ranked.length > 0) {
    try {
      markets = await cg.coinsMarkets({
        ids: ranked.map((coin) => coin.id),
        per_page: ranked.length,
        page: 1,
        price_change_percentage: '24h',
      });
    } catch {
      // Search still works without price enrichment.
    }
  }
  const marketById = new Map(markets.map((market) => [market.id, market]));

  const items: CoinSearchItem[] = ranked.map((coin) => {
    const market = marketById.get(coin.id);
    return {
      id: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      image: market?.image ?? coin.large ?? coin.thumb ?? null,
      marketCapRank: market?.market_cap_rank ?? coin.market_cap_rank ?? null,
      priceUsd: num(market?.current_price),
      change24hPct: num(
        market?.price_change_percentage_24h_in_currency ?? market?.price_change_percentage_24h,
      ),
      marketCapUsd: num(market?.market_cap),
      match: matchKind(coin, term, symbol),
    };
  });

  const bestMatch =
    items.find((item) => symbol !== null && item.symbol.toUpperCase() === symbol) ??
    items[0] ??
    null;

  return {
    query: symbol ? null : term,
    symbol,
    count: items.length,
    bestMatch,
    items,
    asOf,
    attribution: 'Data by CoinGecko API',
    sources: [
      { endpoint: cg.sourceUrl('/search', { query: term }), fetchedAt: asOf },
      ...(markets.length > 0
        ? [
            {
              endpoint: cg.sourceUrl('/coins/markets', {
                vs_currency: 'usd',
                ids: ranked.map((coin) => coin.id).join(','),
                price_change_percentage: '24h',
              }),
              fetchedAt: asOf,
            },
          ]
        : []),
    ],
  };
}

export interface ResolvedCoin {
  id: string;
  address: string;
  symbol: string;
  name: string;
  image: string | null;
  network: string;
}

/**
 * Resolves a CoinGecko id or ticker to a contract address on `network`.
 * Search results are tried exact-symbol first; the first coin with a platform
 * address wins, so tickers shared by several chains still resolve.
 */
export async function resolveCoinAddress(
  cg: CoinGeckoClient,
  opts: { coinId?: string; symbol?: string; network?: string },
): Promise<ResolvedCoin> {
  const network = opts.network ?? 'solana';
  const symbol = opts.symbol?.trim();
  const coinId = opts.coinId?.trim();

  if (!coinId && !symbol) {
    throw new AppError(400, 'Provide address, coinId, or symbol', 'missing_coin');
  }

  let candidates: GeckoSearchCoin[];
  if (coinId) {
    candidates = [{ id: coinId, symbol: symbol ?? '', name: '' }];
  } else {
    const results = await cg.searchCoins(symbol!);
    candidates = results.filter((coin) => coin.symbol.toUpperCase() === symbol!.toUpperCase());
    if (candidates.length === 0) candidates = results.slice(0, 10);
  }

  for (const candidate of candidates.slice(0, 10)) {
    const detail = await cg.coinDetail(candidate.id).catch(() => null);
    const address = detail?.platforms?.[network];
    if (!address) continue;
    return {
      id: detail?.id ?? candidate.id,
      address,
      symbol: detail?.symbol ?? candidate.symbol,
      name: detail?.name ?? candidate.name,
      image: detail?.image?.large ?? candidate.large ?? candidate.thumb ?? null,
      network,
    };
  }

  // Native SOL has no platform address; its wrapped mint is the on-chain OHLCV subject.
  if (network === 'solana' && (symbol?.toUpperCase() === 'SOL' || coinId === 'solana')) {
    const detail = await cg.coinDetail('solana').catch(() => null);
    return {
      id: 'solana',
      address: 'So11111111111111111111111111111111111111112',
      symbol: 'sol',
      name: detail?.name ?? 'Solana',
      image: detail?.image?.large ?? null,
      network,
    };
  }

  throw new AppError(
    404,
    `No ${network} address found for ${symbol ?? coinId}`,
    'coin_not_found',
  );
}
