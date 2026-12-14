import type { CoinGeckoClient } from '../coingecko/client';
import type {
  GeckoWalletBalancesAttributes,
  GeckoWalletPnlAttributes,
  GeckoWalletTradeAttributes,
} from '../coingecko/types';
import type {
  TrackedWallet,
  WalletSnapshot,
  WalletTokenHolding,
  WalletTradeSummary,
} from '../store/types';

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export interface BiggestMove {
  symbol: string;
  address: string;
  change24hPct: number;
  change24hUsd: number;
  valueUsd: number;
  walletAddress?: string;
}

export interface WalletSummary {
  id: string;
  address: string;
  network: string;
  label: string | null;
  deviceToken: string | null;
  totalValueUsd: number | null;
  change24hPct: number | null;
  change24hUsd: number | null;
  holdingsCount?: number;
  realizedPnlUsd?: number;
  unrealizedPnlUsd?: number;
  biggestMove: BiggestMove | null;
  lastRefreshedAt: string | null;
}

export function biggestMove(tokens: WalletTokenHolding[]): BiggestMove | null {
  let best: BiggestMove | null = null;
  for (const token of tokens) {
    if (!Number.isFinite(token.h24Pct) || token.h24Pct <= -100) continue;
    const previousValue = token.valueUsd / (1 + token.h24Pct / 100);
    const change = token.valueUsd - previousValue;
    if (!best || Math.abs(change) > Math.abs(best.change24hUsd)) {
      best = {
        symbol: token.symbol,
        address: token.address,
        change24hPct: token.h24Pct,
        change24hUsd: change,
        valueUsd: token.valueUsd,
      };
    }
  }
  return best;
}

export function buildWalletSnapshot(
  wallet: TrackedWallet,
  balances: GeckoWalletBalancesAttributes,
  pnl: GeckoWalletPnlAttributes | null,
  trades: GeckoWalletTradeAttributes[],
): WalletSnapshot {
  const raw = balances.balances ?? [];
  const totalValueUsd =
    num(balances.total_value_usd) || raw.reduce((sum, b) => sum + num(b.value_usd), 0);

  const tokens: WalletTokenHolding[] = raw
    .map((b) => {
      const valueUsd = num(b.value_usd);
      return {
        address: b.address,
        symbol: b.symbol ?? b.address.slice(0, 4),
        name: b.name,
        balance: num(b.balance),
        priceUsd: num(b.price_usd),
        valueUsd,
        h24Pct: num(b.h24_price_change_percentage),
        sharePct: totalValueUsd > 0 ? (valueUsd / totalValueUsd) * 100 : 0,
      };
    })
    .sort((a, b) => b.valueUsd - a.valueUsd);

  let previousValue = 0;
  for (const token of tokens) {
    if (Number.isFinite(token.h24Pct) && token.h24Pct > -100) {
      previousValue += token.valueUsd / (1 + token.h24Pct / 100);
    }
  }
  const change24hUsd = totalValueUsd - previousValue;
  const change24hPct = previousValue > 0 ? (change24hUsd / previousValue) * 100 : 0;

  const recentTrades: WalletTradeSummary[] = (trades ?? []).slice(0, 50).map((t) => ({
    txHash: t.tx_hash,
    kind: t.kind ?? 'trade',
    volumeUsd: num(t.volume_in_usd),
    timestamp: t.block_timestamp,
    fromToken: t.from_token_address,
    toToken: t.to_token_address,
    anomalous: Boolean(t.is_anomalous),
  }));

  return {
    walletId: wallet.id,
    userId: wallet.userId,
    network: wallet.network,
    address: wallet.address,
    totalValueUsd,
    change24hUsd,
    change24hPct,
    holdingsCount: num(balances.total_holdings) || tokens.length,
    realizedPnlUsd: num(pnl?.total_realized_pnl_usd),
    unrealizedPnlUsd: num(pnl?.total_unrealized_pnl_usd),
    tokens,
    recentTrades,
    at: new Date().toISOString(),
  };
}

export async function refreshWallet(
  cg: CoinGeckoClient,
  wallet: TrackedWallet,
): Promise<WalletSnapshot> {
  const [balances, pnl, trades] = await Promise.all([
    cg.walletBalances(wallet.address, wallet.network),
    cg.walletPnl(wallet.address, wallet.network).catch(() => null),
    cg.walletTrades(wallet.address, wallet.network, 0).catch(() => [] as GeckoWalletTradeAttributes[]),
  ]);
  return buildWalletSnapshot(wallet, balances, pnl, trades);
}

export function walletSummary(
  wallet: TrackedWallet,
  snapshot: WalletSnapshot | undefined,
): WalletSummary {
  const base: WalletSummary = {
    id: wallet.id,
    address: wallet.address,
    network: wallet.network,
    label: wallet.label ?? null,
    deviceToken: wallet.deviceToken ?? null,
    totalValueUsd: null,
    change24hPct: null,
    change24hUsd: null,
    biggestMove: null,
    lastRefreshedAt: wallet.lastRefreshedAt ?? null,
  };
  if (!snapshot) return base;
  return {
    ...base,
    totalValueUsd: snapshot.totalValueUsd,
    change24hPct: snapshot.change24hPct,
    change24hUsd: snapshot.change24hUsd,
    holdingsCount: snapshot.holdingsCount,
    realizedPnlUsd: snapshot.realizedPnlUsd,
    unrealizedPnlUsd: snapshot.unrealizedPnlUsd,
    biggestMove: biggestMove(snapshot.tokens),
    lastRefreshedAt: wallet.lastRefreshedAt ?? snapshot.at,
  };
}

export interface WalletActivityEvent {
  type: 'large_trade' | 'token_share_above' | 'new_token';
  title: string;
  detail: string;
}

export function detectWalletActivity(
  previous: WalletSnapshot | undefined,
  current: WalletSnapshot,
  opts: { largeTradeUsd: number; concentrationPct: number },
): WalletActivityEvent[] {
  if (!previous) return [];
  const events: WalletActivityEvent[] = [];

  const previousTrades = new Set(previous.recentTrades.map((t) => t.txHash));
  const newTrades = current.recentTrades
    .filter((t) => !previousTrades.has(t.txHash) && t.volumeUsd >= opts.largeTradeUsd)
    .sort((a, b) => b.volumeUsd - a.volumeUsd);
  if (newTrades.length > 0) {
    const trade = newTrades[0];
    events.push({
      type: 'large_trade',
      title: `Large ${trade.kind}`,
      detail: `$${Math.round(trade.volumeUsd).toLocaleString()} · ${trade.timestamp}`,
    });
  }

  const previousTokens = new Set(previous.tokens.map((t) => t.address));
  const entered = current.tokens
    .filter((t) => !previousTokens.has(t.address) && t.valueUsd > 0)
    .sort((a, b) => b.valueUsd - a.valueUsd);
  if (entered.length > 0) {
    const token = entered[0];
    events.push({
      type: 'new_token',
      title: `New token: ${token.symbol}`,
      detail: `$${Math.round(token.valueUsd).toLocaleString()} now held`,
    });
  }

  for (const token of current.tokens) {
    const before = previous.tokens.find((t) => t.address === token.address);
    if (token.sharePct >= opts.concentrationPct && (!before || before.sharePct < opts.concentrationPct)) {
      events.push({
        type: 'token_share_above',
        title: `${token.symbol} is ${token.sharePct.toFixed(0)}% of wallet`,
        detail: `Above ${opts.concentrationPct}% concentration`,
      });
      break;
    }
  }

  return events.slice(0, 3);
}
