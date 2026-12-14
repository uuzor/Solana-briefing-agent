export type AlertType =
  | 'mint_authority_change'
  | 'freeze_authority_change'
  | 'holder_share_above'
  | 'liquidity_below_usd'
  | 'liquidity_drop_pct'
  | 'price_above'
  | 'price_below';

export const NUMERIC_ALERT_TYPES: AlertType[] = [
  'holder_share_above',
  'liquidity_below_usd',
  'liquidity_drop_pct',
  'price_above',
  'price_below',
];

export interface User {
  id: string;
  apiKeyHash: string;
  walletAddress?: string;
  label?: string;
  createdAt: string;
  lastSeenAt: string;
  lastDailySummaryAt?: string;
}

export interface WatchlistItem {
  id: string;
  userId: string;
  network: string;
  address: string;
  symbol?: string;
  name?: string;
  note?: string;
  createdAt: string;
}

export interface Device {
  token: string;
  userId: string;
  platform?: string;
  createdAt: string;
  lastSeenAt: string;
}

export interface Alert {
  id: string;
  userId: string;
  network: string;
  address: string;
  symbol?: string;
  name?: string;
  type: AlertType;
  threshold?: number;
  deviceToken: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastTriggeredAt?: string;
}

export interface Snapshot {
  network: string;
  address: string;
  mintAuthority: boolean;
  freezeAuthority: boolean;
  top10Pct: number;
  liquidityUsd: number;
  priceUsd: number;
  holdersCount: number;
  at: string;
}

export interface TrackedWallet {
  id: string;
  userId: string;
  deviceToken?: string;
  network: string;
  address: string;
  label?: string;
  createdAt: string;
  lastRefreshedAt?: string;
  lastActivityAlertAt?: string;
}

export interface WalletTokenHolding {
  address: string;
  symbol: string;
  name?: string;
  balance: number;
  priceUsd: number;
  valueUsd: number;
  h24Pct: number;
  sharePct: number;
}

export interface WalletTradeSummary {
  txHash: string;
  kind: string;
  volumeUsd: number;
  timestamp: string;
  fromToken?: string;
  toToken?: string;
  anomalous?: boolean;
}

export interface WalletSnapshot {
  walletId: string;
  userId: string;
  network: string;
  address: string;
  totalValueUsd: number;
  change24hUsd: number;
  change24hPct: number;
  holdingsCount: number;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  tokens: WalletTokenHolding[];
  recentTrades: WalletTradeSummary[];
  at: string;
}

export interface DB {
  version: 2;
  users: Record<string, User>;
  devices: Record<string, Device>;
  watchlist: Record<string, WatchlistItem>;
  alerts: Record<string, Alert>;
  wallets: Record<string, TrackedWallet>;
  walletSnapshots: Record<string, WalletSnapshot>;
  snapshots: Record<string, Snapshot>;
}
