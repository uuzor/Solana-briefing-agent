import path from 'node:path';
import dotenv from 'dotenv';

// Load the repo-root .env first, then a backend-local .env (which may override).
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config({ override: true });

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

export const config = {
  port: intEnv('PORT', 8080),
  coingeckoApiKey: process.env.COINGECKO_API_KEY ?? '',
  coingeckoBaseUrl: process.env.COINGECKO_BASE_URL ?? 'https://pro-api.coingecko.com/api/v3',
  webAppUrl: (process.env.WEB_APP_URL ?? 'https://tail-brief-web.vercel.app').replace(/\/$/, ''),
  openrouterApiKey: process.env.OPENROUTER_API_KEY ?? process.env.OPENROUTER ?? '',
  openrouterBaseUrl: process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1',
  openrouterModel:
    process.env.OPENROUTER_CHAT_MODEL ?? process.env.OPENROUTER_MODEL ?? 'meta/muse-ember-1.1:free',
  agentMaxSteps: intEnv('AGENT_MAX_STEPS', 6),
  pollIntervalMs: intEnv('POLL_INTERVAL_MS', 30_000),
  alertCooldownMs: intEnv('ALERT_COOLDOWN_MS', 15 * 60_000),
  walletRefreshIntervalMs: intEnv('WALLET_REFRESH_INTERVAL_MS', 3 * 60_000),
  walletActivityCooldownMs: intEnv('WALLET_ACTIVITY_COOLDOWN_MS', 10 * 60_000),
  walletLargeTradeUsd: intEnv('WALLET_LARGE_TRADE_USD', 1_000),
  walletConcentrationPct: intEnv('WALLET_CONCENTRATION_PCT', 60),
  dailySummaryHourUtc: intEnv('DAILY_SUMMARY_HOUR_UTC', 9),
  dailySummaryIntervalMs: intEnv('DAILY_SUMMARY_INTERVAL_MS', 24 * 60 * 60_000),
  widgetMaxStaleMs: intEnv('WIDGET_MAX_STALE_MS', 180_000),
  historyMaxPointsPerSeries: intEnv('HISTORY_MAX_POINTS_PER_SERIES', 200_000),
  historyOverlapCandles: intEnv('HISTORY_OVERLAP_CANDLES', 2),
  ohlcvMaxPages: intEnv('OHLCV_MAX_PAGES', 20),
  databaseUrl: process.env.DATABASE_URL ?? '',
  databaseUrlUnpooled: process.env.DATABASE_URL_UNPOOLED ?? '',
  billingAdminSecret: process.env.BILLING_ADMIN_SECRET ?? '',
  billingProCredits: intEnv('BILLING_PRO_CREDITS', 100),
  billingProDays: intEnv('BILLING_PRO_DAYS', 30),
  usdcMint: process.env.USDC_MINT ?? '',
  usdcRecipient: process.env.USDC_RECIPIENT ?? '',
  neonRealtimeUrl: process.env.NEON_REALTIME_URL ?? '',
  neonRealtimeSecret: process.env.NEON_REALTIME_SECRET ?? '',
  dataDir: process.env.DATA_DIR ?? path.resolve(process.cwd(), 'data'),
  fcmServiceAccountJson: process.env.FCM_SERVICE_ACCOUNT_JSON ?? '',
  fcmProjectId: process.env.FCM_PROJECT_ID ?? '',
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  rateLimitPerMin: intEnv('RATE_LIMIT_PER_MIN', 120),
  logLevel: (process.env.LOG_LEVEL ?? 'info') as 'debug' | 'info' | 'warn' | 'error',
} as const;

export function assertConfig(): void {
  if (!config.coingeckoApiKey) {
    throw new Error('COINGECKO_API_KEY is not set. Put it in .env (see .env.example).');
  }
}
