import { assertConfig, config } from './config';
import { createApp } from './app';
import { CoinGeckoClient } from './coingecko/client';
import type { AppContext } from './context';
import { logger, setLogLevel } from './lib/logger';
import { createFcmClient } from './push/fcm';
import { JsonStore } from './store/jsonStore';
import { startPoller } from './worker/poller';
import { startWalletWorker } from './worker/walletWorker';

async function main(): Promise<void> {
  setLogLevel(config.logLevel);
  assertConfig();

  const store = new JsonStore();
  const cg = new CoinGeckoClient();
  const { client: fcm, mode: pushMode } = createFcmClient(
    config.fcmServiceAccountJson,
    config.fcmProjectId,
  );

  const ctx: AppContext = { store, cg, fcm, pushMode };
  const app = createApp(ctx);
  const stopPoller = startPoller(ctx);
  const stopWalletWorker = startWalletWorker(ctx);

  const server = app.listen(config.port, () => {
    logger.info('server.listening', { port: config.port, pushMode });
  });

  const shutdown = (signal: string) => {
    logger.info('server.shutdown', { signal });
    stopPoller();
    stopWalletWorker();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('fatal:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
