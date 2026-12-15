import type { CoinGeckoClient } from '../coingecko/client';
import type { GeckoPool } from '../coingecko/types';
import { AppError } from '../lib/errors';

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function deepestPool(pools: GeckoPool[]): GeckoPool | undefined {
  return [...pools].sort(
    (a, b) => num(b.attributes.reserve_in_usd) - num(a.attributes.reserve_in_usd),
  )[0];
}

export interface SecurityResult {
  network: string;
  address: string;
  name: string;
  symbol: string;
  image: string | null;
  coingeckoCoinId: string | null;
  categories: string[];
  gtScore: number;
  gtVerified: boolean;
  mintAuthority: boolean;
  freezeAuthority: boolean;
  top10Pct: number;
  holdersCount: number;
  liquidityUsd: number;
  developerHoldingPct: number;
  deepestPool: { address: string; name: string; reserveUsd: number } | null;
  flags: string[];
  score: number;
  verdict: 'safe' | 'caution' | 'danger';
  oneLine: string;
  disclaimer: string;
  asOf: string;
  attribution: string;
  sources: Array<{ endpoint: string; fetchedAt: string }>;
}

export async function getSecurity(
  cg: CoinGeckoClient,
  network: string,
  address: string,
): Promise<SecurityResult> {
  const [info, pools] = await Promise.all([
    cg.tokenInfo(network, address),
    cg.tokenPools(network, address).catch(() => [] as GeckoPool[]),
  ]);

  if (!info) throw new AppError(404, 'Token not found', 'not_found');

  const top10Pct = num(info.holders?.distribution_percentage?.top_10);
  const liquidityUsd = pools.reduce((sum, p) => sum + num(p.attributes.reserve_in_usd), 0);
  const pool = deepestPool(pools);
  const gtScore = num(info.gt_score);
  const mintAuthority = info.mint_authority === 'yes';
  const freezeAuthority = info.freeze_authority === 'yes';
  const developerHoldingPct = num(info.developer_holding_percentage);

  const flags: string[] = [];
  if (mintAuthority) flags.push('mint_authority_active');
  if (freezeAuthority) flags.push('freeze_authority_active');
  if (top10Pct >= 50) flags.push('top10_concentration_high');
  else if (top10Pct >= 30) flags.push('top10_concentration_moderate');
  if (liquidityUsd < 10_000) flags.push('very_low_liquidity');
  else if (liquidityUsd < 50_000) flags.push('low_liquidity');
  if (gtScore > 0 && gtScore < 50) flags.push('low_gt_score');
  if (info.is_honeypot === true) flags.push('honeypot');
  if (developerHoldingPct > 10) flags.push('high_developer_holding');

  // This score is ours, not a CoinGecko field. It is intentionally simple and explainable.
  let score = 100;
  if (mintAuthority) score -= 25;
  if (freezeAuthority) score -= 15;
  if (top10Pct >= 50) score -= 20;
  else if (top10Pct >= 30) score -= 10;
  if (liquidityUsd < 10_000) score -= 35;
  else if (liquidityUsd < 50_000) score -= 20;
  if (gtScore > 0 && gtScore < 50) score -= 15;
  if (developerHoldingPct > 10) score -= 10;
  if (info.is_honeypot === true) score -= 100;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const verdict: SecurityResult['verdict'] = score >= 75 ? 'safe' : score >= 45 ? 'caution' : 'danger';

  const liquidityLabel =
    liquidityUsd >= 1000 ? `$${(liquidityUsd / 1000).toFixed(0)}k` : '<$1k';
  const oneLine = `${info.symbol} · GT ${gtScore ? gtScore.toFixed(0) : 'n/a'} · ${
    mintAuthority ? 'mint authority ON' : 'no mint authority'
  } · top-10 ${top10Pct.toFixed(0)}% · ${liquidityLabel} liquidity`;

  const asOf = new Date().toISOString();
  return {
    network,
    address,
    name: info.name,
    symbol: info.symbol,
    image: info.image?.large ?? info.image_url ?? null,
    coingeckoCoinId: info.coingecko_coin_id ?? null,
    categories: Array.isArray(info.categories) ? info.categories : [],
    gtScore,
    gtVerified: Boolean(info.gt_verified),
    mintAuthority,
    freezeAuthority,
    top10Pct,
    holdersCount: num(info.holders?.count),
    liquidityUsd,
    developerHoldingPct,
    deepestPool: pool
      ? {
          address: pool.attributes.address,
          name: pool.attributes.name,
          reserveUsd: num(pool.attributes.reserve_in_usd),
        }
      : null,
    flags,
    score,
    verdict,
    oneLine,
    disclaimer: 'Score and verdict are computed by this app, not CoinGecko fields.',
    asOf,
    attribution: 'Data by CoinGecko API',
    sources: [
      { endpoint: `/onchain/networks/${network}/tokens/${address}/info`, fetchedAt: asOf },
      { endpoint: `/onchain/networks/${network}/tokens/${address}/pools`, fetchedAt: asOf },
    ],
  };
}
