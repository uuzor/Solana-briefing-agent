import { config } from '../config';
import { TtlCache } from '../lib/cache';
import { AppError, HttpError } from '../lib/errors';
import { fetchJson } from '../lib/http';
import type {
  GeckoCoinDetail,
  GeckoMarketCoin,
  GeckoOhlcvAttributes,
  GeckoPool,
  GeckoResponse,
  GeckoSearchCoin,
  GeckoSearchResponse,
  GeckoTokenInfoAttributes,
  GeckoTokenPriceAttributes,
  GeckoWalletBalancesAttributes,
  GeckoWalletPnlAttributes,
  GeckoWalletTradeAttributes,
} from './types';

export const CACHE_TTL = {
  price: 20_000,
  tokenInfo: 300_000,
  pools: 60_000,
  topHolders: 300_000,
  key: 60_000,
  walletBalances: 30_000,
  walletPnl: 300_000,
  walletTrades: 15_000,
  ohlcv: 5_000,
  markets: 60_000,
  search: 60_000,
  coinDetail: 300_000,
} as const;

/**
 * The only place that talks to CoinGecko. The API key is injected here from the
 * environment and never leaves the server.
 */
export class CoinGeckoClient {
  private readonly cache = new TtlCache();

  constructor(
    private readonly apiKey: string = config.coingeckoApiKey,
    private readonly baseUrl: string = config.coingeckoBaseUrl,
  ) {}

  get cacheStats() {
    return this.cache.stats();
  }

  private url(path: string, params?: Record<string, string | number | undefined>): string {
    const url = new URL(this.baseUrl.replace(/\/+$/, '') + path);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
      }
    }
    return url.toString();
  }

  /** Public, key-free URL for citations. The API key is never included. */
  sourceUrl(path: string, params?: Record<string, string | number | undefined>): string {
    return this.url(path, params);
  }

  private async request<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
    try {
      return await fetchJson<T>(this.url(path, params), {
        headers: { 'x-cg-pro-api-key': this.apiKey, accept: 'application/json' },
      });
    } catch (err) {
      if (err instanceof HttpError) {
        if (err.status === 401 || err.status === 403) {
          throw new AppError(502, 'CoinGecko rejected the request (check the API key and plan).', 'upstream_auth');
        }
        if (err.status === 429) {
          throw new AppError(503, 'CoinGecko rate limit reached; retry shortly.', 'upstream_rate_limited');
        }
      }
      throw err;
    }
  }

  async tokenInfo(network: string, address: string): Promise<GeckoTokenInfoAttributes> {
    return this.cache.getOrLoad(`info:${network}:${address}`, CACHE_TTL.tokenInfo, async () => {
      const res = await this.request<GeckoResponse<{ attributes: GeckoTokenInfoAttributes }>>(
        `/onchain/networks/${encodeURIComponent(network)}/tokens/${encodeURIComponent(address)}/info`,
      );
      return res.data.attributes;
    });
  }

  async tokenPools(network: string, address: string): Promise<GeckoPool[]> {
    return this.cache.getOrLoad(`pools:${network}:${address}`, CACHE_TTL.pools, async () => {
      const res = await this.request<GeckoResponse<GeckoPool[]>>(
        `/onchain/networks/${encodeURIComponent(network)}/tokens/${encodeURIComponent(address)}/pools`,
      );
      return res.data;
    });
  }

  async tokenPrice(network: string, addresses: string[]): Promise<Record<string, string>> {
    const key = `price:${network}:${addresses.join(',')}`;
    return this.cache.getOrLoad(key, CACHE_TTL.price, async () => {
      const joined = addresses.map(encodeURIComponent).join(',');
      const res = await this.request<GeckoResponse<{ attributes: GeckoTokenPriceAttributes }>>(
        `/onchain/simple/networks/${encodeURIComponent(network)}/token_price/${joined}`,
      );
      return res.data.attributes.token_prices;
    });
  }

  async topHolders(network: string, address: string) {
    return this.cache.getOrLoad(`holders:${network}:${address}`, CACHE_TTL.topHolders, async () => {
      const res = await this.request<GeckoResponse<{ attributes: { holders: Array<Record<string, unknown>> } }>>(
        `/onchain/networks/${encodeURIComponent(network)}/tokens/${encodeURIComponent(address)}/top_holders`,
      );
      return res.data.attributes.holders;
    });
  }

  /** Market data for watchlist/interest discovery; one call can cover many coin ids. */
  async coinsMarkets(params: {
    vs_currency?: string;
    ids?: string[];
    category?: string;
    order?: string;
    per_page?: number;
    page?: number;
    price_change_percentage?: string;
    sparkline?: boolean;
  } = {}): Promise<GeckoMarketCoin[]> {
    const query = {
      vs_currency: params.vs_currency ?? 'usd',
      ids: params.ids?.join(','),
      category: params.category,
      order: params.order ?? 'market_cap_desc',
      per_page: params.per_page ?? 20,
      page: params.page ?? 1,
      price_change_percentage: params.price_change_percentage ?? '24h',
      sparkline: params.sparkline ? 'true' : 'false',
    };
    const key = `markets:${JSON.stringify(query)}`;
    return this.cache.getOrLoad(key, CACHE_TTL.markets, () =>
      this.request<GeckoMarketCoin[]>('/coins/markets', query),
    );
  }

  /** Account usage/credits — used for budget monitoring, never for user data. */
  async keyInfo(): Promise<Record<string, unknown>> {
    return this.cache.getOrLoad('key', CACHE_TTL.key, () => this.request<Record<string, unknown>>('/key'));
  }

  /** Free-text coin search. Returns icons and CoinGecko ids, not prices. */
  async searchCoins(query: string): Promise<GeckoSearchCoin[]> {
    const term = query.trim();
    return this.cache.getOrLoad(`search:${term.toLowerCase()}`, CACHE_TTL.search, async () => {
      const res = await this.request<GeckoSearchResponse>('/search', { query: term });
      return res.coins ?? [];
    });
  }

  /** Coin metadata, including `platforms` (the Solana mint lives at `platforms.solana`). */
  async coinDetail(id: string): Promise<GeckoCoinDetail> {
    return this.cache.getOrLoad(`coin:${id}`, CACHE_TTL.coinDetail, () =>
      this.request<GeckoCoinDetail>(`/coins/${encodeURIComponent(id)}`, {
        localization: 'false',
        tickers: 'false',
        market_data: 'false',
        community_data: 'false',
        developer_data: 'false',
        sparkline: 'false',
      }),
    );
  }

  /**
   * OHLCV page, newest first. The persistent HistoryStore owns long-term reuse;
   * this short TTL only coalesces concurrent page fetches.
   */
  async tokenOhlcv(
    network: string,
    address: string,
    timeframe: 'day' | 'hour' | 'minute',
    opts: { beforeTimestamp?: number; limit?: number; currency?: string } = {},
  ): Promise<GeckoOhlcvAttributes> {
    const limit = opts.limit ?? 1_000;
    const currency = opts.currency ?? 'usd';
    const key = `ohlcv:${network}:${address}:${timeframe}:${opts.beforeTimestamp ?? 'latest'}:${limit}:${currency}`;
    return this.cache.getOrLoad(key, CACHE_TTL.ohlcv, async () => {
      const res = await this.request<GeckoResponse<{ attributes: GeckoOhlcvAttributes }>>(
        `/onchain/networks/${encodeURIComponent(network)}/tokens/${encodeURIComponent(address)}/ohlcv/${timeframe}`,
        { limit, currency, before_timestamp: opts.beforeTimestamp },
      );
      return res.data.attributes;
    });
  }

  // ---- tracked wallets ----

  async walletBalances(address: string, network = 'solana'): Promise<GeckoWalletBalancesAttributes> {
    return this.cache.getOrLoad(
      `wbal:${network}:${address}`,
      CACHE_TTL.walletBalances,
      async () => {
        const res = await this.request<GeckoResponse<{ attributes: GeckoWalletBalancesAttributes }>>(
          `/onchain/wallets/${encodeURIComponent(address)}/balances`,
          { networks: network },
        );
        return res.data.attributes;
      },
    );
  }

  async walletPnl(address: string, network = 'solana'): Promise<GeckoWalletPnlAttributes> {
    return this.cache.getOrLoad(`wpnl:${network}:${address}`, CACHE_TTL.walletPnl, async () => {
      const res = await this.request<GeckoResponse<{ attributes: GeckoWalletPnlAttributes }>>(
        `/onchain/wallets/${encodeURIComponent(address)}/pnl`,
        { networks: network },
      );
      return res.data.attributes;
    });
  }

  async walletTrades(
    address: string,
    network = 'solana',
    minVolumeUsd = 0,
  ): Promise<GeckoWalletTradeAttributes[]> {
    return this.cache.getOrLoad(
      `wtrades:${network}:${address}:${minVolumeUsd}`,
      CACHE_TTL.walletTrades,
      async () => {
        const res = await this.request<GeckoResponse<Array<{ attributes: GeckoWalletTradeAttributes }>>>(
          `/onchain/networks/${encodeURIComponent(network)}/wallets/${encodeURIComponent(address)}/trades`,
          { trade_volume_in_usd_greater_than: minVolumeUsd },
        );
        return res.data.map((trade) => trade.attributes);
      },
    );
  }
}
