import { config } from '../config';
import { TtlCache } from '../lib/cache';
import { AppError, HttpError } from '../lib/errors';
import { fetchJson } from '../lib/http';
import type {
  GeckoPool,
  GeckoResponse,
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

  /** Account usage/credits — used for budget monitoring, never for user data. */
  async keyInfo(): Promise<Record<string, unknown>> {
    return this.cache.getOrLoad('key', CACHE_TTL.key, () => this.request<Record<string, unknown>>('/key'));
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
