import crypto from 'node:crypto';
import {
  BriefSchema,
  type Brief,
  type BriefItem,
  type BriefKind,
  type BriefPersonalization,
  type BriefSectionType,
  type UserInterestProfile,
} from '@tail-brief/shared';
import type { CoinGeckoClient } from '../../coingecko/client';
import type { GeckoMarketCoin } from '../../coingecko/types';
import { config } from '../../config';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import type { BriefStore } from '../../store/briefStore';
import type { Store } from '../../store/store';
import type {
  TrackedWallet,
  WalletSnapshot,
  WalletTokenHolding,
  WatchlistItem,
} from '../../store/types';
import { getSecurity, type SecurityResult } from '../security';
import { refreshWallet } from '../wallets';
import { BriefDraft } from './draft';

const MAX_WATCHLIST = 8;
const MAX_SPECIFIC_TOKENS = 4;
const MAX_TOKEN_REFS = 8;
const MAX_MOVERS = 5;
const MAX_INTEREST_TAGS = 5;
const MAX_INTEREST_ITEMS_PER_TAG = 2;
const MAX_SAFETY = 3;
const MAX_WALLET_SAFETY = 3;
const MAX_RWA = 3;

/** Category ids are hints; an empty result simply skips that interest. */
const TAG_CATEGORY: Record<string, string> = {
  'asset_class:memecoin': 'meme-token',
  'asset_class:rwa-stock': 'tokenized-stocks',
  'asset_class:etf': 'tokenized-etfs',
  'asset_class:stablecoin': 'stablecoins',
  'asset_class:layer1': 'layer-1',
  'asset_class:defi': 'decentralized-finance-defi',
  'ecosystem:solana': 'solana-ecosystem',
  'ecosystem:ethereum': 'ethereum-ecosystem',
  'ecosystem:base': 'base-ecosystem',
  'sector:tech': 'technology',
  'sector:ecommerce': 'e-commerce',
  'sector:ai': 'artificial-intelligence',
  'sector:energy': 'energy',
  'sector:healthcare': 'healthcare',
  'sector:finance': 'finance',
  'theme:rwa': 'real-world-assets-rwa',
  'theme:memes': 'meme-token',
};

const FLAG_LABELS: Record<string, string> = {
  mint_authority_active: 'Mint authority is active',
  freeze_authority_active: 'Freeze authority is active',
  top10_concentration_high: 'Top holders are concentrated',
  top10_concentration_moderate: 'Top-holder concentration is elevated',
  very_low_liquidity: 'Liquidity is very thin',
  low_liquidity: 'Liquidity is thin',
  low_gt_score: 'CoinGecko trust score is low',
  honeypot: 'Honeypot flag',
  high_developer_holding: 'Developer holds a large share',
};

interface Exclusions {
  tokens: Set<string>;
  tags: Set<string>;
  topics: Set<string>;
}

interface TokenRef {
  key: string;
  network: string;
  address: string;
  symbol?: string;
  name?: string;
  source: 'watchlist' | 'interest';
  interestWeight?: number;
}

interface TokenCitations {
  info?: string;
  pools?: string;
  markets?: string;
  price?: string;
}

interface TokenData {
  ref: TokenRef;
  symbol: string;
  name?: string;
  coinId?: string;
  priceUsd?: number;
  change24hPct?: number;
  marketCapUsd?: number;
  volume24hUsd?: number;
  security?: SecurityResult;
  citations: TokenCitations;
  asOf: string;
}

interface SecurityEntry {
  key: string;
  network: string;
  address: string;
  symbol: string;
  security: SecurityResult;
  citations: { info: string; pools: string };
}

interface WalletCitations {
  balances: string;
  pnl: string;
  trades: string;
}

interface MoverCandidate {
  key: string;
  kind: 'wallet' | 'token';
  materiality: number;
  symbol: string;
  address: string;
  name?: string;
  walletToken?: WalletTokenHolding;
  tokenData?: TokenData;
}

export interface BriefCollectorDeps {
  store: Store;
  briefs: BriefStore;
  cg: CoinGeckoClient;
}

export interface CollectBriefInput {
  walletId?: string;
  kind: BriefKind;
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function finite(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address;
}

function formatUsd(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) return `$${Math.round(abs).toLocaleString('en-US')}`;
  if (abs >= 1) return `$${abs.toFixed(2)}`;
  return `$${abs.toFixed(4)}`;
}

function formatPct(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

function tokenKey(network: string, address: string): string {
  return `token:${network}:${address}`;
}

function coinKey(id: string): string {
  return `coin:${id}`;
}

function marketPct(coin: GeckoMarketCoin): number {
  return (
    finite(coin.price_change_percentage_24h_in_currency) ??
    finite(coin.price_change_percentage_24h) ??
    0
  );
}

function buildExclusions(profile: UserInterestProfile): Exclusions {
  const exclusions: Exclusions = { tokens: new Set(), tags: new Set(), topics: new Set() };
  for (const exclusion of profile.exclusions) {
    const value = exclusion.value.toLowerCase();
    if (exclusion.kind === 'token') exclusions.tokens.add(value);
    else if (exclusion.kind === 'tag') exclusions.tags.add(exclusion.value);
    else exclusions.topics.add(value);
  }
  return exclusions;
}

function excludedToken(
  exclusions: Exclusions,
  input: { address?: string; coinId?: string; symbol?: string; name?: string },
): boolean {
  if (input.address && exclusions.tokens.has(input.address.toLowerCase())) return true;
  if (input.coinId && exclusions.tokens.has(input.coinId.toLowerCase())) return true;
  if (input.symbol && exclusions.topics.has(input.symbol.toLowerCase())) return true;
  if (input.name && exclusions.topics.has(input.name.toLowerCase())) return true;
  return false;
}

function personalization(profile: UserInterestProfile): BriefPersonalization {
  const declared =
    profile.interests.some((interest) => interest.source === 'declared') ||
    profile.tokens.some((token) => token.source === 'declared');
  const inferred =
    profile.interests.some((interest) => interest.source !== 'declared') ||
    profile.tokens.some((token) => token.source !== 'declared');
  return {
    tagIds: profile.interests.map((interest) => interest.tagId),
    tokenAddresses: profile.tokens.map((token) => token.address),
    exclusions: profile.exclusions.map((exclusion) => exclusion.value),
    source: declared && inferred ? 'mixed' : declared ? 'declared' : inferred ? 'inferred' : 'default',
  };
}

async function resolveWallet(
  deps: BriefCollectorDeps,
  userId: string,
  walletId?: string,
): Promise<{ wallet?: TrackedWallet; snapshot?: WalletSnapshot }> {
  const wallets = await deps.store.listWallets(userId);
  const wallet = walletId ? wallets.find((candidate) => candidate.id === walletId) : wallets[0];
  if (walletId && !wallet) throw new AppError(404, 'Wallet not found', 'not_found');
  if (!wallet) return {};

  let snapshot = await deps.store.getWalletSnapshot(wallet.id);
  const stale =
    !snapshot ||
    !Number.isFinite(Date.parse(snapshot.at)) ||
    Date.now() - Date.parse(snapshot.at) > config.walletRefreshIntervalMs;
  if (stale) {
    try {
      snapshot = await refreshWallet(deps.cg, wallet);
      await deps.store.setWalletSnapshot(snapshot);
      await deps.store.markWalletRefreshed(wallet.id);
    } catch (err) {
      logger.warn('brief.wallet_refresh_failed', {
        walletId: wallet.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return { wallet, snapshot };
}

async function fetchSecurity(
  cg: CoinGeckoClient,
  network: string,
  address: string,
): Promise<SecurityResult | undefined> {
  try {
    return await getSecurity(cg, network, address);
  } catch (err) {
    logger.warn('brief.security_failed', {
      network,
      address,
      error: err instanceof Error ? err.message : String(err),
    });
    return undefined;
  }
}

function registerSecurityCitations(
  draft: BriefDraft,
  cg: CoinGeckoClient,
  network: string,
  address: string,
  security: SecurityResult,
): { info: string; pools: string } {
  const infoEndpoint = `/onchain/networks/${encodeURIComponent(network)}/tokens/${encodeURIComponent(address)}/info`;
  const poolsEndpoint = `/onchain/networks/${encodeURIComponent(network)}/tokens/${encodeURIComponent(address)}/pools`;
  const info = draft.addCitation({
    endpoint: infoEndpoint,
    params: { network, address },
    fetchedAt: security.asOf,
    sourceUrl: cg.sourceUrl(infoEndpoint, { network, address }),
  });
  const pools = draft.addCitation({
    endpoint: poolsEndpoint,
    params: { network, address },
    fetchedAt: security.asOf,
    sourceUrl: cg.sourceUrl(poolsEndpoint, { network, address }),
  });
  return { info, pools };
}

function addWalletSection(
  draft: BriefDraft,
  cg: CoinGeckoClient,
  wallet: TrackedWallet | undefined,
  snapshot: WalletSnapshot | undefined,
): WalletCitations | undefined {
  if (!wallet || !snapshot) return undefined;

  const totalValue = finite(snapshot.totalValueUsd) ?? 0;
  const changePct = finite(snapshot.change24hPct) ?? 0;
  const changeUsd = finite(snapshot.change24hUsd) ?? 0;
  const holdingsCount = finite(snapshot.holdingsCount) ?? 0;

  const balancesEndpoint = `/onchain/wallets/${encodeURIComponent(snapshot.address)}/balances`;
  const pnlEndpoint = `/onchain/wallets/${encodeURIComponent(snapshot.address)}/pnl`;
  const tradesEndpoint = `/onchain/networks/${encodeURIComponent(snapshot.network)}/wallets/${encodeURIComponent(snapshot.address)}/trades`;

  const balances = draft.addCitation({
    endpoint: balancesEndpoint,
    params: { networks: snapshot.network },
    fetchedAt: snapshot.at,
    sourceUrl: cg.sourceUrl(balancesEndpoint, { networks: snapshot.network }),
  });
  const pnl = draft.addCitation({
    endpoint: pnlEndpoint,
    params: { networks: snapshot.network },
    fetchedAt: snapshot.at,
    sourceUrl: cg.sourceUrl(pnlEndpoint, { networks: snapshot.network }),
  });
  const trades = draft.addCitation({
    endpoint: tradesEndpoint,
    params: { trade_volume_in_usd_greater_than: 0 },
    fetchedAt: snapshot.at,
    sourceUrl: cg.sourceUrl(tradesEndpoint, { trade_volume_in_usd_greater_than: 0 }),
  });

  const valueMetric = draft.addMetric({
    kind: 'value',
    label: 'Wallet value',
    value: round(Math.max(0, totalValue), 2),
    unit: 'usd',
    citationId: balances,
    asOf: snapshot.at,
  });
  const changePctMetric = draft.addMetric({
    kind: 'change',
    label: '24h change',
    value: round(changePct, 2),
    unit: 'pct',
    citationId: balances,
    asOf: snapshot.at,
  });
  const changeUsdMetric = draft.addMetric({
    kind: 'change',
    label: '24h change (USD)',
    value: round(changeUsd, 2),
    unit: 'usd',
    citationId: balances,
    asOf: snapshot.at,
  });
  const holdingsMetric = draft.addMetric({
    kind: 'count',
    label: 'Holdings',
    value: Math.max(0, Math.round(holdingsCount)),
    unit: 'count',
    citationId: balances,
    asOf: snapshot.at,
  });
  const realizedMetric = draft.addMetric({
    kind: 'value',
    label: 'Realized PnL',
    value: round(finite(snapshot.realizedPnlUsd) ?? 0, 2),
    unit: 'usd',
    citationId: pnl,
    asOf: snapshot.at,
  });
  const unrealizedMetric = draft.addMetric({
    kind: 'value',
    label: 'Unrealized PnL',
    value: round(finite(snapshot.unrealizedPnlUsd) ?? 0, 2),
    unit: 'usd',
    citationId: pnl,
    asOf: snapshot.at,
  });

  draft.addItem('wallet', {
    title: `${wallet.label ?? shortAddress(snapshot.address)} overview`,
    why: 'Largest holding and 24h move',
    metricIds: [
      valueMetric,
      changePctMetric,
      changeUsdMetric,
      holdingsMetric,
      realizedMetric,
      unrealizedMetric,
    ],
    citationIds: [balances, pnl],
    materiality: Math.abs(changePct),
    metadata: { walletId: wallet.id, address: snapshot.address, network: snapshot.network },
  });

  const topTrade = snapshot.recentTrades[0];
  if (topTrade && topTrade.volumeUsd > 0) {
    const tradeMetric = draft.addMetric({
      kind: 'flow',
      label: 'Recent trade volume',
      value: round(topTrade.volumeUsd, 2),
      unit: 'usd',
      citationId: trades,
      asOf: snapshot.at,
    });
    draft.addItem('wallet', {
      title: `Recent ${topTrade.kind}`,
      why: 'Latest trade in this wallet',
      metricIds: [tradeMetric],
      citationIds: [trades],
      materiality: topTrade.volumeUsd / 1000,
      metadata: { txHash: topTrade.txHash, timestamp: topTrade.timestamp },
    });
  }

  return { balances, pnl, trades };
}

async function collectTokenData(
  draft: BriefDraft,
  cg: CoinGeckoClient,
  profile: UserInterestProfile,
  watchlist: WatchlistItem[],
  exclusions: Exclusions,
): Promise<TokenData[]> {
  const refs = new Map<string, TokenRef>();

  for (const item of watchlist.slice(0, MAX_WATCHLIST)) {
    if (
      excludedToken(exclusions, {
        address: item.address,
        symbol: item.symbol,
        name: item.name,
      })
    ) {
      continue;
    }
    refs.set(tokenKey(item.network, item.address), {
      key: tokenKey(item.network, item.address),
      network: item.network,
      address: item.address,
      symbol: item.symbol,
      name: item.name,
      source: 'watchlist',
    });
  }

  for (const token of profile.tokens.slice(0, MAX_SPECIFIC_TOKENS)) {
    if (excludedToken(exclusions, { address: token.address, symbol: token.symbol, name: token.name })) {
      continue;
    }
    const key = tokenKey(token.network, token.address);
    const existing = refs.get(key);
    if (existing) {
      existing.interestWeight = Math.max(existing.interestWeight ?? 0, token.weight);
      existing.symbol = existing.symbol ?? token.symbol;
      existing.name = existing.name ?? token.name;
    } else {
      refs.set(key, {
        key,
        network: token.network,
        address: token.address,
        symbol: token.symbol,
        name: token.name,
        source: 'interest',
        interestWeight: token.weight,
      });
    }
  }

  const selected = [...refs.values()].slice(0, MAX_TOKEN_REFS);
  if (selected.length === 0) return [];

  const securityMap = new Map<
    string,
    { security: SecurityResult; citations: { info: string; pools: string } }
  >();
  const fetchedSecurity = await Promise.all(
    selected.map(async (ref) => ({
      ref,
      security: await fetchSecurity(cg, ref.network, ref.address),
    })),
  );
  for (const { ref, security } of fetchedSecurity) {
    if (!security) continue;
    securityMap.set(ref.key, {
      security,
      citations: registerSecurityCitations(draft, cg, ref.network, ref.address, security),
    });
  }

  const coinIds = [
    ...new Set(
      [...securityMap.values()]
        .map((entry) => entry.security.coingeckoCoinId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const marketById = new Map<string, GeckoMarketCoin>();
  let marketsCitation: string | undefined;
  let marketsFetchedAt: string | undefined;

  if (coinIds.length > 0) {
    try {
      const markets = await cg.coinsMarkets({
        ids: coinIds,
        per_page: Math.min(250, coinIds.length),
        price_change_percentage: '24h',
      });
      marketsFetchedAt = new Date().toISOString();
      for (const coin of markets) marketById.set(coin.id, coin);
      const params = {
        vs_currency: 'usd',
        ids: coinIds.join(','),
        order: 'market_cap_desc',
        per_page: Math.min(250, coinIds.length),
        page: 1,
        price_change_percentage: '24h',
      };
      marketsCitation = draft.addCitation({
        endpoint: '/coins/markets',
        params,
        fetchedAt: marketsFetchedAt,
        sourceUrl: cg.sourceUrl('/coins/markets', params),
      });
    } catch (err) {
      logger.warn('brief.markets_failed', {
        coinIds,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const priceByKey = new Map<string, number>();
  const priceCitationByNetwork = new Map<string, string>();
  const priceFetchedAtByNetwork = new Map<string, string>();
  const byNetwork = new Map<string, TokenRef[]>();
  for (const ref of selected) {
    if (securityMap.get(ref.key)?.security.coingeckoCoinId) continue;
    const list = byNetwork.get(ref.network) ?? [];
    list.push(ref);
    byNetwork.set(ref.network, list);
  }

  const priceResults = await Promise.all(
    [...byNetwork.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(async ([network, refsForNetwork]) => {
        try {
          const addresses = refsForNetwork.map((ref) => ref.address);
          const prices = await cg.tokenPrice(network, addresses);
          return { network, addresses, prices, fetchedAt: new Date().toISOString() };
        } catch (err) {
          logger.warn('brief.price_failed', {
            network,
            error: err instanceof Error ? err.message : String(err),
          });
          return undefined;
        }
      }),
  );

  for (const result of priceResults) {
    if (!result) continue;
    const endpoint = `/onchain/simple/networks/${encodeURIComponent(result.network)}/token_price/${result.addresses
      .map(encodeURIComponent)
      .join(',')}`;
    const citation = draft.addCitation({
      endpoint,
      params: { network: result.network },
      fetchedAt: result.fetchedAt,
      sourceUrl: cg.sourceUrl(endpoint, { network: result.network }),
    });
    priceCitationByNetwork.set(result.network, citation);
    priceFetchedAtByNetwork.set(result.network, result.fetchedAt);
    for (const [address, price] of Object.entries(result.prices)) {
      const value = Number(price);
      if (Number.isFinite(value)) priceByKey.set(tokenKey(result.network, address), value);
    }
  }

  return selected.map((ref) => {
    const securityEntry = securityMap.get(ref.key);
    const coinId = securityEntry?.security.coingeckoCoinId ?? undefined;
    const market = coinId ? marketById.get(coinId) : undefined;
    const price = finite(market?.current_price) ?? priceByKey.get(ref.key);
    const asOf =
      (market ? marketsFetchedAt : undefined) ??
      securityEntry?.security.asOf ??
      priceFetchedAtByNetwork.get(ref.network) ??
      new Date().toISOString();
    return {
      ref,
      symbol: ref.symbol ?? securityEntry?.security.symbol ?? market?.symbol ?? shortAddress(ref.address),
      name: ref.name ?? securityEntry?.security.name ?? market?.name,
      coinId,
      priceUsd: price,
      change24hPct: market ? marketPct(market) : undefined,
      marketCapUsd: finite(market?.market_cap),
      volume24hUsd: finite(market?.total_volume),
      security: securityEntry?.security,
      citations: {
        info: securityEntry?.citations.info,
        pools: securityEntry?.citations.pools,
        markets: market ? marketsCitation : undefined,
        price: priceByKey.has(ref.key) ? priceCitationByNetwork.get(ref.network) : undefined,
      },
      asOf,
    };
  });
}

function addTokenMetrics(draft: BriefDraft, data: TokenData): { metricIds: string[]; citationIds: string[] } {
  const metricIds: string[] = [];
  const citationIds = new Set<string>();
  const priceCitation = data.citations.markets ?? data.citations.price;
  if (!priceCitation) return { metricIds, citationIds: [] };

  if (data.priceUsd !== undefined) {
    metricIds.push(
      draft.addMetric({
        kind: 'price',
        label: 'Price',
        value: round(data.priceUsd, 6),
        unit: 'usd',
        citationId: priceCitation,
        asOf: data.asOf,
      }),
    );
    citationIds.add(priceCitation);
  }
  if (data.change24hPct !== undefined) {
    metricIds.push(
      draft.addMetric({
        kind: 'change',
        label: '24h change',
        value: round(data.change24hPct, 2),
        unit: 'pct',
        citationId: priceCitation,
        asOf: data.asOf,
      }),
    );
    citationIds.add(priceCitation);
  }
  if (data.marketCapUsd !== undefined && data.citations.markets) {
    metricIds.push(
      draft.addMetric({
        kind: 'value',
        label: 'Market cap',
        value: round(data.marketCapUsd, 0),
        unit: 'usd',
        citationId: data.citations.markets,
        asOf: data.asOf,
      }),
    );
    citationIds.add(data.citations.markets);
  }
  if (data.volume24hUsd !== undefined && data.citations.markets) {
    metricIds.push(
      draft.addMetric({
        kind: 'value',
        label: '24h volume',
        value: round(data.volume24hUsd, 0),
        unit: 'usd',
        citationId: data.citations.markets,
        asOf: data.asOf,
      }),
    );
    citationIds.add(data.citations.markets);
  }

  return { metricIds, citationIds: [...citationIds] };
}

function addMarketMetrics(
  draft: BriefDraft,
  coin: GeckoMarketCoin,
  citationId: string,
  asOf: string,
): { metricIds: string[]; citationIds: string[] } {
  const metricIds: string[] = [];
  const price = finite(coin.current_price);
  const change = finite(coin.price_change_percentage_24h_in_currency) ?? finite(coin.price_change_percentage_24h);
  const marketCap = finite(coin.market_cap);
  const volume = finite(coin.total_volume);

  if (price !== undefined) {
    metricIds.push(
      draft.addMetric({
        kind: 'price',
        label: 'Price',
        value: round(price, 6),
        unit: 'usd',
        citationId,
        asOf,
      }),
    );
  }
  if (change !== undefined) {
    metricIds.push(
      draft.addMetric({
        kind: 'change',
        label: '24h change',
        value: round(change, 2),
        unit: 'pct',
        citationId,
        asOf,
      }),
    );
  }
  if (marketCap !== undefined) {
    metricIds.push(
      draft.addMetric({
        kind: 'value',
        label: 'Market cap',
        value: round(marketCap, 0),
        unit: 'usd',
        citationId,
        asOf,
      }),
    );
  }
  if (volume !== undefined) {
    metricIds.push(
      draft.addMetric({
        kind: 'value',
        label: '24h volume',
        value: round(volume, 0),
        unit: 'usd',
        citationId,
        asOf,
      }),
    );
  }

  return { metricIds, citationIds: metricIds.length > 0 ? [citationId] : [] };
}

function addSecurityMetrics(
  draft: BriefDraft,
  entry: SecurityEntry,
): { metricIds: string[]; citationIds: string[] } {
  const { security, citations } = entry;
  const metricIds = [
    draft.addMetric({
      kind: 'safety',
      label: 'Safety score',
      value: security.score,
      unit: 'score',
      citationId: citations.info,
      asOf: security.asOf,
    }),
    draft.addMetric({
      kind: 'safety',
      label: 'Top-10 holder share',
      value: round(security.top10Pct, 2),
      unit: 'pct',
      citationId: citations.info,
      asOf: security.asOf,
    }),
    draft.addMetric({
      kind: 'value',
      label: 'Liquidity',
      value: round(security.liquidityUsd, 0),
      unit: 'usd',
      citationId: citations.pools,
      asOf: security.asOf,
    }),
    draft.addMetric({
      kind: 'safety',
      label: 'Mint authority',
      value: security.mintAuthority,
      unit: 'boolean',
      citationId: citations.info,
      asOf: security.asOf,
    }),
    draft.addMetric({
      kind: 'safety',
      label: 'Freeze authority',
      value: security.freezeAuthority,
      unit: 'boolean',
      citationId: citations.info,
      asOf: security.asOf,
    }),
  ];
  if (security.gtScore > 0) {
    metricIds.push(
      draft.addMetric({
        kind: 'safety',
        label: 'GT score',
        value: round(security.gtScore, 0),
        unit: 'score',
        citationId: citations.info,
        asOf: security.asOf,
      }),
    );
  }
  return { metricIds, citationIds: [citations.info, citations.pools] };
}

function addMovers(
  draft: BriefDraft,
  snapshot: WalletSnapshot | undefined,
  tokenData: TokenData[],
  walletCitations: WalletCitations | undefined,
  profile: UserInterestProfile,
  exclusions: Exclusions,
): { topSymbol?: string } {
  const candidates = new Map<string, MoverCandidate>();

  if (snapshot && walletCitations) {
    for (const token of snapshot.tokens) {
      if (token.valueUsd <= 0 || !Number.isFinite(token.h24Pct)) continue;
      if (excludedToken(exclusions, { address: token.address, symbol: token.symbol, name: token.name })) {
        continue;
      }
      const key = tokenKey(snapshot.network, token.address);
      const previousValue = token.h24Pct > -100 ? token.valueUsd / (1 + token.h24Pct / 100) : token.valueUsd;
      const changeUsd = token.valueUsd - previousValue;
      candidates.set(key, {
        key,
        kind: 'wallet',
        materiality: Math.abs(changeUsd),
        symbol: token.symbol,
        address: token.address,
        name: token.name,
        walletToken: token,
      });
    }
  }

  for (const data of tokenData) {
    if (candidates.has(data.ref.key) || data.change24hPct === undefined) continue;
    candidates.set(data.ref.key, {
      key: data.ref.key,
      kind: 'token',
      materiality: Math.abs(data.change24hPct) * (data.ref.interestWeight ?? 0.8),
      symbol: data.symbol,
      address: data.ref.address,
      name: data.name,
      tokenData: data,
    });
  }

  const selected = [...candidates.values()]
    .sort((a, b) => b.materiality - a.materiality || a.key.localeCompare(b.key))
    .slice(0, MAX_MOVERS);

  for (let i = 0; i < selected.length; i += 1) {
    const candidate = selected[i];
    if (candidate.kind === 'wallet' && candidate.walletToken && snapshot && walletCitations) {
      const token = candidate.walletToken;
      const priceMetric = draft.addMetric({
        kind: 'price',
        label: 'Price',
        value: round(token.priceUsd, 6),
        unit: 'usd',
        citationId: walletCitations.balances,
        asOf: snapshot.at,
      });
      const changeMetric = draft.addMetric({
        kind: 'change',
        label: '24h change',
        value: round(token.h24Pct, 2),
        unit: 'pct',
        citationId: walletCitations.balances,
        asOf: snapshot.at,
      });
      const valueMetric = draft.addMetric({
        kind: 'value',
        label: 'Holding value',
        value: round(token.valueUsd, 2),
        unit: 'usd',
        citationId: walletCitations.balances,
        asOf: snapshot.at,
      });
      const shareMetric = draft.addMetric({
        kind: 'value',
        label: 'Wallet share',
        value: round(token.sharePct, 2),
        unit: 'pct',
        citationId: walletCitations.balances,
        asOf: snapshot.at,
      });
      const specific = profile.tokens.find((interest) => interest.address === token.address);
      draft.addItem(
        'movers',
        {
          symbol: token.symbol,
          address: token.address,
          name: token.name,
          title: `${token.symbol} ${formatPct(token.h24Pct)}`,
          why: i === 0 ? 'Largest wallet move' : 'Wallet holding move',
          metricIds: [priceMetric, changeMetric, valueMetric, shareMetric],
          citationIds: [walletCitations.balances],
          interestWeight: specific?.weight,
          materiality: candidate.materiality,
          metadata: { source: 'wallet', sharePct: round(token.sharePct, 2) },
        },
        { dedupeKey: candidate.key },
      );
      continue;
    }

    if (candidate.tokenData) {
      const data = candidate.tokenData;
      const metrics = addTokenMetrics(draft, data);
      if (metrics.metricIds.length === 0) continue;
      draft.addItem(
        'movers',
        {
          symbol: data.symbol,
          address: data.ref.address,
          name: data.name,
          title: `${data.symbol} ${formatPct(data.change24hPct ?? 0)}`,
          why:
            data.ref.interestWeight !== undefined
              ? 'You asked to follow this token'
              : 'On your watchlist',
          metricIds: metrics.metricIds,
          citationIds: metrics.citationIds,
          interestWeight: data.ref.interestWeight,
          materiality: candidate.materiality,
          metadata: { source: data.ref.source, coinId: data.coinId },
        },
        { dedupeKey: candidate.key },
      );
    }
  }

  return { topSymbol: selected[0]?.symbol };
}

async function addInterests(
  draft: BriefDraft,
  cg: CoinGeckoClient,
  profile: UserInterestProfile,
  tokenData: TokenData[],
  exclusions: Exclusions,
): Promise<void> {
  const byKey = new Map(tokenData.map((data) => [data.ref.key, data]));

  for (const token of profile.tokens) {
    const key = tokenKey(token.network, token.address);
    const data = byKey.get(key);
    if (!data || draft.has(key)) continue;
    const metrics = addTokenMetrics(draft, data);
    if (metrics.metricIds.length === 0) continue;
    draft.addItem(
      'interests',
      {
        symbol: data.symbol,
        address: data.ref.address,
        name: data.name,
        title: `${data.symbol}${data.name ? ` (${data.name})` : ''}`,
        why: 'You asked to follow this token',
        metricIds: metrics.metricIds,
        citationIds: metrics.citationIds,
        interestWeight: token.weight,
        materiality: Math.abs(data.change24hPct ?? 0) * token.weight,
        metadata: { source: 'specific_token', coinId: data.coinId },
      },
      { dedupeKey: key },
    );
  }

  const interests = [...profile.interests]
    .filter((interest) => interest.weight > 0 && !exclusions.tags.has(interest.tagId))
    .sort((a, b) => b.weight - a.weight || a.tagId.localeCompare(b.tagId))
    .slice(0, MAX_INTEREST_TAGS);

  for (const interest of interests) {
    const category = TAG_CATEGORY[interest.tagId];
    if (!category) continue;
    let coins: GeckoMarketCoin[] = [];
    let citationId: string | undefined;
    let fetchedAt: string | undefined;
    try {
      coins = await cg.coinsMarkets({
        category,
        per_page: 5,
        price_change_percentage: '24h',
      });
      fetchedAt = new Date().toISOString();
      const params = {
        vs_currency: 'usd',
        category,
        order: 'market_cap_desc',
        per_page: 5,
        page: 1,
        price_change_percentage: '24h',
      };
      citationId = draft.addCitation({
        endpoint: '/coins/markets',
        params,
        fetchedAt,
        sourceUrl: cg.sourceUrl('/coins/markets', params),
      });
    } catch (err) {
      logger.warn('brief.interest_category_failed', {
        tagId: interest.tagId,
        category,
        error: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    let added = 0;
    for (const coin of coins) {
      if (added >= MAX_INTEREST_ITEMS_PER_TAG) break;
      if (!citationId || !fetchedAt) break;
      if (
        excludedToken(exclusions, {
          coinId: coin.id,
          symbol: coin.symbol,
          name: coin.name,
        })
      ) {
        continue;
      }
      if (draft.has(coinKey(coin.id))) continue;
      const metrics = addMarketMetrics(draft, coin, citationId, fetchedAt);
      if (metrics.metricIds.length === 0) continue;
      const change = marketPct(coin);
      draft.addItem(
        'interests',
        {
          symbol: coin.symbol.toUpperCase(),
          title: `${coin.name} (${coin.symbol.toUpperCase()})`,
          why: `Matches your ${interest.tag?.label ?? interest.tagId} interest`,
          metricIds: metrics.metricIds,
          citationIds: metrics.citationIds,
          interestTagIds: [interest.tagId],
          interestWeight: clamp(interest.weight, 0, 1),
          materiality: Math.abs(change) * interest.weight,
          metadata: { source: 'category', category, coinId: coin.id },
        },
        { dedupeKey: coinKey(coin.id) },
      );
      added += 1;
    }
  }
}

async function addDiscovery(
  draft: BriefDraft,
  cg: CoinGeckoClient,
  exclusions: Exclusions,
): Promise<void> {
  try {
    const coins = await cg.coinsMarkets({ per_page: 10, price_change_percentage: '24h' });
    const fetchedAt = new Date().toISOString();
    const params = {
      vs_currency: 'usd',
      order: 'market_cap_desc',
      per_page: 10,
      page: 1,
      price_change_percentage: '24h',
    };
    const citationId = draft.addCitation({
      endpoint: '/coins/markets',
      params,
      fetchedAt,
      sourceUrl: cg.sourceUrl('/coins/markets', params),
    });
    for (const coin of coins) {
      if (draft.has(coinKey(coin.id))) continue;
      if (excludedToken(exclusions, { coinId: coin.id, symbol: coin.symbol, name: coin.name })) {
        continue;
      }
      const metrics = addMarketMetrics(draft, coin, citationId, fetchedAt);
      if (metrics.metricIds.length === 0) continue;
      draft.addItem(
        'discovery',
        {
          symbol: coin.symbol.toUpperCase(),
          title: `${coin.name} (${coin.symbol.toUpperCase()})`,
          why: 'A market name outside your usual interests',
          metricIds: metrics.metricIds,
          citationIds: metrics.citationIds,
          materiality: Math.abs(marketPct(coin)),
          metadata: { source: 'discovery', coinId: coin.id },
        },
        { dedupeKey: coinKey(coin.id) },
      );
      break;
    }
  } catch (err) {
    logger.warn('brief.discovery_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function addRwaSection(
  draft: BriefDraft,
  cg: CoinGeckoClient,
  exclusions: Exclusions,
): Promise<void> {
  try {
    const coins = await cg.coinsMarkets({
      category: 'tokenized-stock',
      order: 'market_cap_desc',
      per_page: 5,
      price_change_percentage: '24h',
    });
    const fetchedAt = new Date().toISOString();
    const params = {
      vs_currency: 'usd',
      category: 'tokenized-stock',
      order: 'market_cap_desc',
      per_page: 5,
      page: 1,
      price_change_percentage: '24h',
    };
    const citationId = draft.addCitation({
      endpoint: '/coins/markets',
      params,
      fetchedAt,
      sourceUrl: cg.sourceUrl('/coins/markets', params),
    });

    for (const coin of coins.slice(0, MAX_RWA)) {
      if (draft.has(coinKey(coin.id))) continue;
      if (excludedToken(exclusions, { coinId: coin.id, symbol: coin.symbol, name: coin.name })) {
        continue;
      }
      const metrics = addMarketMetrics(draft, coin, citationId, fetchedAt);
      if (metrics.metricIds.length === 0) continue;
      draft.addItem(
        'rwa',
        {
          symbol: coin.symbol.toUpperCase(),
          title: `${coin.name} (${coin.symbol.toUpperCase()})`,
          why: 'Tokenized equity in the long tail',
          metricIds: metrics.metricIds,
          citationIds: metrics.citationIds,
          materiality: Math.abs(marketPct(coin)),
          metadata: { source: 'rwa', coinId: coin.id, assetType: 'tokenized-stock' },
        },
        { dedupeKey: coinKey(coin.id) },
      );
    }
  } catch (err) {
    logger.warn('brief.rwa_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function addSafety(
  draft: BriefDraft,
  cg: CoinGeckoClient,
  snapshot: WalletSnapshot | undefined,
  tokenData: TokenData[],
  exclusions: Exclusions,
): Promise<number> {
  const entries = new Map<string, SecurityEntry>();
  for (const data of tokenData) {
    if (!data.security) continue;
    const citations = {
      info: data.citations.info,
      pools: data.citations.pools,
    };
    if (!citations.info || !citations.pools) continue;
    entries.set(data.ref.key, {
      key: data.ref.key,
      network: data.ref.network,
      address: data.ref.address,
      symbol: data.symbol,
      security: data.security,
      citations: { info: citations.info, pools: citations.pools },
    });
  }

  if (snapshot) {
    const topHoldings = [...snapshot.tokens]
      .filter(
        (token) =>
          token.valueUsd > 0 &&
          !excludedToken(exclusions, {
            address: token.address,
            symbol: token.symbol,
            name: token.name,
          }),
      )
      .sort((a, b) => b.valueUsd - a.valueUsd || a.address.localeCompare(b.address))
      .slice(0, MAX_WALLET_SAFETY);
    const fetched = await Promise.all(
      topHoldings.map(async (token) => ({
        token,
        security: entries.has(tokenKey(snapshot.network, token.address))
          ? undefined
          : await fetchSecurity(cg, snapshot.network, token.address),
      })),
    );
    for (const { token, security } of fetched) {
      if (!security) continue;
      const key = tokenKey(snapshot.network, token.address);
      entries.set(key, {
        key,
        network: snapshot.network,
        address: token.address,
        symbol: token.symbol,
        security,
        citations: registerSecurityCitations(draft, cg, snapshot.network, token.address, security),
      });
    }
  }

  const selected = [...entries.values()]
    .sort((a, b) => {
      const byScore = (100 - b.security.score) - (100 - a.security.score);
      return (
        byScore ||
        b.security.flags.length - a.security.flags.length ||
        a.key.localeCompare(b.key)
      );
    })
    .slice(0, MAX_SAFETY);

  let flagCount = 0;
  for (const entry of selected) {
    flagCount += entry.security.flags.length;
    const metrics = addSecurityMetrics(draft, entry);
    if (metrics.metricIds.length === 0) continue;
    const why =
      entry.security.flags.length > 0
        ? (FLAG_LABELS[entry.security.flags[0]] ?? entry.security.oneLine)
        : 'No major safety flags';
    draft.addItem(
      'safety',
      {
        symbol: entry.symbol,
        address: entry.address,
        title: `${entry.symbol} safety: ${entry.security.verdict}`,
        why,
        metricIds: metrics.metricIds,
        citationIds: metrics.citationIds,
        materiality: (100 - entry.security.score) / 100 + entry.security.flags.length * 0.1,
        metadata: {
          score: entry.security.score,
          verdict: entry.security.verdict,
          flags: entry.security.flags,
        },
      },
      { dedupeKey: `safety:${entry.key}` },
    );
  }
  return flagCount;
}

export async function collectBrief(
  deps: BriefCollectorDeps,
  userId: string,
  input: CollectBriefInput,
): Promise<Brief> {
  const asOf = new Date().toISOString();
  const [profile, watchlist, resolved] = await Promise.all([
    deps.briefs.getInterestProfile(userId),
    deps.store.listWatchlist(userId),
    resolveWallet(deps, userId, input.walletId),
  ]);
  const exclusions = buildExclusions(profile);
  const draft = new BriefDraft();

  const walletCitations = addWalletSection(draft, deps.cg, resolved.wallet, resolved.snapshot);
  const tokenData = await collectTokenData(
    draft,
    deps.cg,
    profile,
    watchlist,
    exclusions,
  );
  const { topSymbol } = addMovers(
    draft,
    resolved.snapshot,
    tokenData,
    walletCitations,
    profile,
    exclusions,
  );
  await addInterests(draft, deps.cg, profile, tokenData, exclusions);
  const flagCount = await addSafety(draft, deps.cg, resolved.snapshot, tokenData, exclusions);
  await addRwaSection(draft, deps.cg, exclusions);
  await addDiscovery(draft, deps.cg, exclusions);

  const summaryParts: string[] = [];
  const walletChangePct = resolved.snapshot ? finite(resolved.snapshot.change24hPct) ?? 0 : 0;
  const walletChangeUsd = resolved.snapshot ? finite(resolved.snapshot.change24hUsd) ?? 0 : 0;
  const walletTotal = resolved.snapshot ? finite(resolved.snapshot.totalValueUsd) ?? 0 : 0;
  const walletHoldings = resolved.snapshot ? finite(resolved.snapshot.holdingsCount) ?? 0 : 0;
  if (resolved.snapshot) {
    const direction = walletChangePct >= 0 ? 'up' : 'down';
    summaryParts.push(
      `Your wallet is ${direction} ${Math.abs(walletChangePct).toFixed(1)}% (${formatUsd(
        walletChangeUsd,
      )}) today.`,
    );
  }
  if (topSymbol) summaryParts.push(`${topSymbol} is the biggest move.`);
  if (profile.interests.length > 0) {
    summaryParts.push(
      `Following ${profile.interests.length} declared interest${profile.interests.length === 1 ? '' : 's'}.`,
    );
  }
  if (flagCount > 0) {
    summaryParts.push(
      `${flagCount} safety flag${flagCount === 1 ? '' : 's'} ${flagCount === 1 ? 'needs' : 'need'} attention.`,
    );
  }
  if (summaryParts.length === 0) summaryParts.push('Your Tail Brief is ready.');

  const brief: Brief = {
    id: crypto.randomUUID(),
    userId,
    walletId: resolved.wallet?.id ?? null,
    kind: input.kind,
    status: 'ready',
    asOf,
    generatedAt: asOf,
    wallet: resolved.snapshot
      ? {
          network: resolved.snapshot.network,
          address: resolved.snapshot.address,
          label: resolved.wallet?.label ?? null,
          totalValueUsd: Math.max(0, walletTotal),
          change24hUsd: walletChangeUsd,
          change24hPct: walletChangePct,
          holdingsCount: Math.max(0, Math.round(walletHoldings)),
        }
      : null,
    personalization: personalization(profile),
    summary: summaryParts.join(' ').slice(0, 1000),
    sections: draft.buildSections(),
    metrics: draft.getMetrics(),
    citations: draft.getCitations(),
    attribution: 'Data by CoinGecko API',
    visibility: 'private',
    createdAt: asOf,
    updatedAt: asOf,
  };

  const parsed = BriefSchema.safeParse(brief);
  if (!parsed.success) {
    logger.error('brief.validation_failed', {
      userId,
      issues: parsed.error.issues.slice(0, 5),
    });
    throw new AppError(500, 'Brief validation failed', 'brief_invalid');
  }

  await deps.briefs.saveBrief(parsed.data);
  return parsed.data;
}
