import type { CoinGeckoClient } from '../coingecko/client';
import type { GeckoPool } from '../coingecko/types';
import { AppError } from '../lib/errors';

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function poolPrice(pool: GeckoPool): number {
  return num(pool.attributes.token_price_usd) || num(pool.attributes.base_token_price_usd);
}

export interface ExitQuote {
  network: string;
  address: string;
  symbol: string | null;
  name: string | null;
  pool: { address: string; name: string; reserveUsd: number } | null;
  priceUsd: number;
  amountTokens: number;
  grossUsd: number;
  priceImpactPct: number;
  avgPriceUsd: number;
  netUsd: number;
  warnings: string[];
  estimate: true;
  disclaimer: string;
  asOf: string;
  attribution: string;
  sources: Array<{ endpoint: string; fetchedAt: string }>;
}

/**
 * Rough "if I sold this now" estimate from pool liquidity using a constant-product
 * approximation. It is not a binding quote and does not simulate a transaction.
 */
export async function getExitQuote(
  cg: CoinGeckoClient,
  network: string,
  address: string,
  opts: { amount?: number; amountUsd?: number },
): Promise<ExitQuote> {
  const [pools, info] = await Promise.all([
    cg.tokenPools(network, address),
    cg.tokenInfo(network, address).catch(() => null),
  ]);

  const usable = pools.filter(
    (p) => num(p.attributes.reserve_in_usd) > 0 && poolPrice(p) > 0,
  );
  if (usable.length === 0) {
    throw new AppError(422, 'No liquid pool found for this token', 'no_liquidity');
  }

  usable.sort(
    (a, b) => num(b.attributes.reserve_in_usd) - num(a.attributes.reserve_in_usd),
  );
  const pool = usable[0].attributes;
  const priceUsd = poolPrice(usable[0]);
  const liquidityUsd = num(pool.reserve_in_usd);
  if (priceUsd <= 0) throw new AppError(422, 'Price unavailable', 'no_price');

  let amountTokens: number;
  if (opts.amount !== undefined) {
    amountTokens = opts.amount;
  } else if (opts.amountUsd !== undefined) {
    amountTokens = opts.amountUsd / priceUsd;
  } else {
    throw new AppError(400, 'Provide amount or amountUsd', 'missing_amount');
  }
  if (!Number.isFinite(amountTokens) || amountTokens <= 0) {
    throw new AppError(400, 'amount must be positive', 'invalid_amount');
  }

  const grossUsd = amountTokens * priceUsd;
  // Assume roughly half the pool's USD reserve sits on the base-token side.
  const baseReserveTokens = Math.max(1e-9, liquidityUsd / 2 / priceUsd);
  const impact = Math.min(0.99, amountTokens / (baseReserveTokens + amountTokens));
  const netUsd = grossUsd * (1 - impact);
  const avgPriceUsd = netUsd / amountTokens;

  const warnings: string[] = [];
  if (impact > 0.05) warnings.push('price_impact_above_5pct');
  if (impact > 0.15) warnings.push('price_impact_above_15pct');
  if (liquidityUsd < 50_000) warnings.push('thin_liquidity');

  const asOf = new Date().toISOString();
  return {
    network,
    address,
    symbol: info?.symbol ?? null,
    name: info?.name ?? null,
    pool: { address: pool.address, name: pool.name, reserveUsd: liquidityUsd },
    priceUsd,
    amountTokens,
    grossUsd,
    priceImpactPct: impact * 100,
    avgPriceUsd,
    netUsd,
    warnings,
    estimate: true,
    disclaimer:
      'Estimate from pool liquidity (constant-product approximation), not a binding quote or on-chain simulation.',
    asOf,
    attribution: 'Data by CoinGecko API',
    sources: [{ endpoint: `/onchain/networks/${network}/tokens/${address}/pools`, fetchedAt: asOf }],
  };
}
