import { config } from '../config';
import type { RealtimeFacade } from '../context';
import { logger } from '../lib/logger';

// @neon/realtime is ESM-only; the backend compiles to CommonJS. Native import()
// keeps the build CJS while loading the SDK at runtime.
const nativeImport = new Function('specifier', 'return import(specifier)') as <T>(
  specifier: string,
) => Promise<T>;

let modulePromise: Promise<any> | null = null;

async function loadModule(): Promise<any> {
  if (!modulePromise) modulePromise = nativeImport<any>('@neon/realtime/server');
  return modulePromise;
}

export async function createRealtimeFacade(): Promise<RealtimeFacade | null> {
  if (!config.databaseUrl || !config.neonRealtimeUrl || !config.neonRealtimeSecret) {
    logger.warn('realtime.disabled', { reason: 'missing DATABASE_URL or NEON_REALTIME_*' });
    return null;
  }

  try {
    const mod = await loadModule();
    const db = new URL(config.databaseUrl).pathname.replace(/^\//, '') || 'neondb';
    const server = mod.createRealtime({
      url: config.neonRealtimeUrl,
      secret: config.neonRealtimeSecret,
      db,
    });
    logger.info('realtime.ready', { db });

    return {
      url: config.neonRealtimeUrl,
      db,
      async sealWalletSnapshots(userId: string) {
        const query = mod.rawSql(
          `SELECT wallet_id, user_id, network, address, total_value_usd, change_24h_usd, change_24h_pct, holdings_count, at
           FROM wallet_snapshots WHERE user_id = $1 ORDER BY at DESC LIMIT 20`,
          [userId],
        );
        return server.seal({ query });
      },
      close() {
        server.close();
      },
    };
  } catch (err) {
    logger.error('realtime.init_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}
