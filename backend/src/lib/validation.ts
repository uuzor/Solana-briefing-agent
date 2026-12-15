import { z } from 'zod';
import { AppError } from './errors';
import { NUMERIC_ALERT_TYPES, type AlertType } from '../store/types';

const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function assertAddress(network: string, address: string): void {
  if (network === 'solana' && !SOLANA_ADDRESS_RE.test(address)) {
    throw new AppError(400, 'Invalid Solana address', 'invalid_address');
  }
  if (address.length < 8 || address.length > 100) {
    throw new AppError(400, 'Invalid address', 'invalid_address');
  }
}

export const networkQuery = z.object({
  network: z.string().min(1).max(40).default('solana'),
});

export const searchQuery = z
  .object({
    q: z.string().trim().min(1).max(80).optional(),
    query: z.string().trim().min(1).max(80).optional(),
    symbol: z.string().trim().min(1).max(40).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .refine((v) => Boolean(v.q || v.query || v.symbol), {
    message: 'Provide q, query, or symbol',
  });

export const exitQuoteQuery = z
  .object({
    network: z.string().min(1).max(40).default('solana'),
    amount: z.coerce.number().positive().optional(),
    amountUsd: z.coerce.number().positive().optional(),
  })
  .refine((v) => v.amount !== undefined || v.amountUsd !== undefined, {
    message: 'Provide amount (token units) or amountUsd',
  });

export const ohlcvQuery = z.object({
  network: z.string().min(1).max(40).default('solana'),
  timeframe: z.enum(['day', 'hour', 'minute']).default('hour'),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(5_000).default(500),
});

// ---- users ----

export const createUserSchema = z.object({
  walletAddress: z.string().min(8).max(100).optional(),
  label: z.string().max(80).optional(),
});

// ---- devices ----

export const createDeviceSchema = z.object({
  token: z.string().min(8).max(4096),
  platform: z.enum(['android', 'ios', 'web', 'unknown']).optional(),
});

// ---- alerts ----

const alertTypeEnum = z.enum([
  'mint_authority_change',
  'freeze_authority_change',
  'holder_share_above',
  'liquidity_below_usd',
  'liquidity_drop_pct',
  'price_above',
  'price_below',
]);

const alertRuleFields = {
  type: alertTypeEnum,
  threshold: z.number().finite().optional(),
  symbol: z.string().max(40).optional(),
  name: z.string().max(120).optional(),
};

function refineThreshold(value: { type: AlertType; threshold?: number }, ctx: z.RefinementCtx): void {
  if (NUMERIC_ALERT_TYPES.includes(value.type) && value.threshold === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `threshold is required for ${value.type}`,
      path: ['threshold'],
    });
  }
}

export const alertRuleSchema = z.object(alertRuleFields).superRefine(refineThreshold);

export const createAlertSchema = z
  .object({
    network: z.string().min(1).max(40).default('solana'),
    address: z.string().min(8).max(100),
    deviceToken: z.string().min(8).max(4096).optional(),
    addToWatchlist: z.boolean().default(true),
    ...alertRuleFields,
  })
  .superRefine(refineThreshold);

export const listAlertsQuery = z.object({
  network: z.string().min(1).max(40).optional(),
  address: z.string().min(8).max(100).optional(),
});

// ---- watchlist ----

export const createWatchlistSchema = z
  .object({
    network: z.string().min(1).max(40).default('solana'),
    address: z.string().min(8).max(100).optional(),
    coinId: z.string().trim().min(1).max(120).optional(),
    symbol: z.string().max(40).optional(),
    name: z.string().max(120).optional(),
    note: z.string().max(280).optional(),
    deviceToken: z.string().min(8).max(4096).optional(),
    alerts: z.array(alertRuleSchema).max(20).optional(),
  })
  .refine((v) => Boolean(v.address || v.coinId || v.symbol), {
    message: 'Provide address, coinId, or symbol',
  });

export const updateWatchlistSchema = z.object({
  note: z.string().max(280).optional(),
  symbol: z.string().max(40).optional(),
  name: z.string().max(120).optional(),
});

export const listWatchlistQuery = z.object({
  enrich: z.enum(['none', 'price', 'security']).default('price'),
});

// ---- tracked wallets ----

export const createWalletSchema = z.object({
  network: z.string().min(1).max(40).default('solana'),
  address: z.string().min(8).max(100),
  label: z.string().max(80).optional(),
  deviceToken: z.string().min(8).max(4096).optional(),
});

export const updateWalletSchema = z.object({
  label: z.string().max(80).optional(),
  deviceToken: z.string().min(8).max(4096).optional(),
});

export const listWalletsQuery = z.object({
  deviceToken: z.string().min(8).max(4096).optional(),
});

export const widgetQuery = z.object({
  deviceToken: z.string().min(8).max(4096).optional(),
});
