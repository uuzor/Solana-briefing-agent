import type { CoinGeckoClient } from '../coingecko/client';
import type { GeckoPool, GeckoTokenInfoAttributes } from '../coingecko/types';
import type { Alert, Snapshot } from '../store/types';

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function snapshotFrom(
  info: GeckoTokenInfoAttributes,
  pools: GeckoPool[],
  network: string,
  address: string,
): Snapshot {
  const deepest = [...pools].sort(
    (a, b) => num(b.attributes.reserve_in_usd) - num(a.attributes.reserve_in_usd),
  )[0];
  return {
    network,
    address,
    mintAuthority: info.mint_authority === 'yes',
    freezeAuthority: info.freeze_authority === 'yes',
    top10Pct: num(info.holders?.distribution_percentage?.top_10),
    liquidityUsd: pools.reduce((sum, p) => sum + num(p.attributes.reserve_in_usd), 0),
    priceUsd: deepest
      ? num(deepest.attributes.token_price_usd) || num(deepest.attributes.base_token_price_usd)
      : 0,
    holdersCount: num(info.holders?.count),
    at: new Date().toISOString(),
  };
}

export async function buildSnapshot(
  cg: CoinGeckoClient,
  network: string,
  address: string,
): Promise<Snapshot> {
  const [info, pools] = await Promise.all([
    cg.tokenInfo(network, address),
    cg.tokenPools(network, address).catch(() => [] as GeckoPool[]),
  ]);
  return snapshotFrom(info, pools, network, address);
}

export interface AlertEvaluation {
  triggered: boolean;
  title?: string;
  body?: string;
}

function fire(title: string, body: string): AlertEvaluation {
  return { triggered: true, title, body };
}

export function evaluateAlert(
  alert: Alert,
  prev: Snapshot | undefined,
  curr: Snapshot,
  symbol?: string,
): AlertEvaluation {
  const label = symbol || curr.address.slice(0, 4);
  const threshold = alert.threshold ?? 0;

  switch (alert.type) {
    case 'mint_authority_change':
      if (prev && prev.mintAuthority !== curr.mintAuthority) {
        return fire(
          `Mint authority ${curr.mintAuthority ? 'enabled' : 'removed'} on ${label}`,
          `Mint authority is now ${curr.mintAuthority ? 'active' : 'none'}. Data by CoinGecko API.`,
        );
      }
      break;

    case 'freeze_authority_change':
      if (prev && prev.freezeAuthority !== curr.freezeAuthority) {
        return fire(
          `Freeze authority ${curr.freezeAuthority ? 'enabled' : 'removed'} on ${label}`,
          `Freeze authority is now ${curr.freezeAuthority ? 'active' : 'none'}. Data by CoinGecko API.`,
        );
      }
      break;

    case 'holder_share_above':
      if (curr.top10Pct >= threshold && (!prev || prev.top10Pct < threshold)) {
        return fire(
          `Top-10 holders crossed ${threshold}% on ${label}`,
          `Top-10 now hold ${curr.top10Pct.toFixed(1)}%. Data by CoinGecko API.`,
        );
      }
      break;

    case 'liquidity_below_usd':
      if (curr.liquidityUsd < threshold && (!prev || prev.liquidityUsd >= threshold)) {
        return fire(
          `Liquidity below $${threshold.toLocaleString()} on ${label}`,
          `Liquidity is now $${Math.round(curr.liquidityUsd).toLocaleString()}. Data by CoinGecko API.`,
        );
      }
      break;

    case 'liquidity_drop_pct':
      if (prev && prev.liquidityUsd > 0) {
        const drop = ((prev.liquidityUsd - curr.liquidityUsd) / prev.liquidityUsd) * 100;
        if (drop >= threshold) {
          return fire(
            `Liquidity dropped ${drop.toFixed(0)}% on ${label}`,
            `Liquidity fell from $${Math.round(prev.liquidityUsd).toLocaleString()} to $${Math.round(
              curr.liquidityUsd,
            ).toLocaleString()}. Data by CoinGecko API.`,
          );
        }
      }
      break;

    case 'price_above':
      if (curr.priceUsd > threshold && (!prev || prev.priceUsd <= threshold)) {
        return fire(
          `${label} above $${threshold}`,
          `Price is $${curr.priceUsd}. Data by CoinGecko API.`,
        );
      }
      break;

    case 'price_below':
      if (curr.priceUsd < threshold && (!prev || prev.priceUsd >= threshold)) {
        return fire(
          `${label} below $${threshold}`,
          `Price is $${curr.priceUsd}. Data by CoinGecko API.`,
        );
      }
      break;
  }

  return { triggered: false };
}
