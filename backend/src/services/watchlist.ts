import type { CoinGeckoClient } from '../coingecko/client';
import type { Store } from '../store/store';
import type { WatchlistItem } from '../store/types';
import { getSecurity } from './security';

export type WatchlistEnrichment = 'none' | 'price' | 'security';

export interface EnrichedWatchlistItem extends WatchlistItem {
  priceUsd: number | null;
  alerts: number;
  security?: { score: number; verdict: string; oneLine: string; flags: string[] } | null;
}

export async function enrichWatchlist(
  store: Store,
  cg: CoinGeckoClient,
  userId: string,
  enrich: WatchlistEnrichment,
): Promise<EnrichedWatchlistItem[]> {
  const items = await store.listWatchlist(userId);
  if (items.length === 0) return [];

  const alertCounts = new Map<string, number>();
  for (const alert of await store.listAlerts(userId)) {
    const key = `${alert.network}:${alert.address}`;
    alertCounts.set(key, (alertCounts.get(key) ?? 0) + 1);
  }

  const priceByKey = new Map<string, number>();
  if (enrich !== 'none') {
    const byNetwork = new Map<string, string[]>();
    for (const item of items) {
      const list = byNetwork.get(item.network);
      if (list) list.push(item.address);
      else byNetwork.set(item.network, [item.address]);
    }

    await Promise.all(
      [...byNetwork.entries()].map(async ([network, addresses]) => {
        try {
          const prices = await cg.tokenPrice(network, addresses);
          for (const [address, price] of Object.entries(prices)) {
            const value = Number(price);
            if (Number.isFinite(value)) priceByKey.set(`${network}:${address}`, value);
          }
        } catch {
          // Price enrichment is best-effort; the watchlist still renders without it.
        }
      }),
    );
  }

  const out: EnrichedWatchlistItem[] = [];
  for (const item of items) {
    const key = `${item.network}:${item.address}`;
    const entry: EnrichedWatchlistItem = {
      ...item,
      priceUsd: priceByKey.get(key) ?? null,
      alerts: alertCounts.get(key) ?? 0,
    };
    if (enrich === 'security') {
      try {
        const security = await getSecurity(cg, item.network, item.address);
        entry.security = {
          score: security.score,
          verdict: security.verdict,
          oneLine: security.oneLine,
          flags: security.flags,
        };
      } catch {
        entry.security = null;
      }
    }
    out.push(entry);
  }
  return out;
}
