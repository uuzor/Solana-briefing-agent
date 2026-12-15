export interface GeckoTokenHolders {
  count?: number;
  distribution_percentage?: {
    top_10?: string;
    '11_20'?: string;
    '21_40'?: string;
    rest?: string;
  };
  last_updated?: string;
}

export interface GeckoTokenInfoAttributes {
  address: string;
  name: string;
  symbol: string;
  decimals?: number;
  image_url?: string | null;
  image?: { thumb?: string; small?: string; large?: string } | null;
  coingecko_coin_id?: string | null;
  gt_score?: number;
  gt_verified?: boolean;
  holders?: GeckoTokenHolders;
  mint_authority?: string;
  freeze_authority?: string;
  is_honeypot?: boolean | null;
  developer_address?: string | null;
  developer_holding_percentage?: number | null;
  categories?: string[];
  description?: string;
  [key: string]: unknown;
}

export interface GeckoPoolAttributes {
  address: string;
  name: string;
  base_token_price_usd?: string;
  quote_token_price_usd?: string;
  token_price_usd?: string;
  reserve_in_usd?: string;
  fdv_usd?: string | null;
  market_cap_usd?: string | null;
  volume_usd?: Record<string, string> | string;
  pool_created_at?: string;
  price_change_percentage?: Record<string, string>;
  [key: string]: unknown;
}

export interface GeckoPool {
  id?: string;
  type?: string;
  attributes: GeckoPoolAttributes;
}

export interface GeckoResponse<T> {
  data: T;
}

export interface GeckoTokenPriceAttributes {
  token_prices: Record<string, string>;
}

export interface GeckoMarketCoin {
  id: string;
  symbol: string;
  name: string;
  current_price?: number | null;
  market_cap?: number | null;
  market_cap_rank?: number | null;
  total_volume?: number | null;
  price_change_percentage_24h?: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  image?: string | null;
  last_updated?: string;
  categories?: string[];
  [key: string]: unknown;
}

export interface GeckoSearchCoin {
  id: string;
  name: string;
  api_symbol?: string;
  symbol: string;
  market_cap_rank?: number | null;
  thumb?: string | null;
  large?: string | null;
  score?: number;
}

export interface GeckoSearchResponse {
  coins: GeckoSearchCoin[];
  exchanges?: Array<Record<string, unknown>>;
  icos?: Array<Record<string, unknown>>;
  categories?: Array<Record<string, unknown>>;
  nfts?: Array<Record<string, unknown>>;
}

export interface GeckoCoinDetail {
  id: string;
  symbol: string;
  name: string;
  image?: { thumb?: string; small?: string; large?: string } | null;
  platforms?: Record<string, string>;
  market_cap_rank?: number | null;
  [key: string]: unknown;
}

export interface GeckoOhlcvAttributes {
  ohlcv_list: number[][];
}

export interface GeckoWalletBalance {
  network: string;
  address: string;
  token_type?: string;
  name?: string;
  symbol?: string;
  decimals?: number;
  coingecko_coin_id?: string | null;
  balance_raw?: string;
  balance?: string;
  price_usd?: string;
  value_usd?: string;
  h24_price_change_percentage?: string;
  total_reserve_in_usd?: string;
  [key: string]: unknown;
}

export interface GeckoWalletBalancesAttributes {
  wallet_address: string;
  total_value_usd: number;
  total_holdings: number;
  networks?: Array<Record<string, unknown>>;
  balances: GeckoWalletBalance[];
  [key: string]: unknown;
}

export interface GeckoWalletPnlAttributes {
  wallet_address: string;
  total_realized_pnl_usd: number;
  total_unrealized_pnl_usd: number;
  total_tokens: number;
  networks?: Array<Record<string, unknown>>;
  token_stats?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface GeckoWalletTradeAttributes {
  pool_address: string;
  pool_dex?: string;
  block_number?: number;
  block_timestamp: string;
  tx_hash: string;
  tx_from_address?: string;
  kind?: string;
  from_token_address?: string;
  to_token_address?: string;
  from_token_amount?: string;
  to_token_amount?: string;
  price_from_in_usd?: string;
  price_to_in_usd?: string;
  volume_in_usd?: string;
  is_anomalous?: boolean;
  [key: string]: unknown;
}
