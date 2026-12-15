import { assertConfig, config } from './config';
import { createApp } from './app';
import { CoinGeckoClient } from './coingecko/client';
import type { AppContext } from './context';
import { logger, setLogLevel } from './lib/logger';
import { createFcmClient } from './push/fcm';
import { createRealtimeFacade } from './realtime/facade';
import { createStores } from './store/createStores';
import { startPoller } from './worker/poller';
import { startWalletWorker } from './worker/walletWorker';

async function main(): Promise<void> {
  setLogLevel(config.logLevel);
  assertConfig();

  const { store, briefs, billing, history, analytics, kind: storeKind, close: closeStores } =
    await createStores();
  const realtime = await createRealtimeFacade();
  const cg = new CoinGeckoClient();
  const { client: fcm, mode: pushMode } = createFcmClient(
    config.fcmServiceAccountJson,
    config.fcmProjectId,
  );

  const ctx: AppContext = {
    store,
    briefs,
    billing,
    cg,
    fcm,
    history,
    analytics,
    realtime,
    storeKind,
    pushMode,
  };
  const app = createApp(ctx);
  const stopPoller = startPoller(ctx);
  const stopWalletWorker = startWalletWorker(ctx);

  const server = app.listen(config.port, () => {
    logger.info('server.listening', {
      port: config.port,
      pushMode,
      store: storeKind,
      realtime: Boolean(realtime),
    });
  });

  const shutdown = (signal: string) => {
    logger.info('server.shutdown', { signal });
    stopPoller();
    stopWalletWorker();
    realtime?.close();
    server.close(() => {
      void closeStores().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('fatal:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
