import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../backend/src/app';
import { assertConfig, config } from '../backend/src/config';
import { CoinGeckoClient } from '../backend/src/coingecko/client';
import type { AppContext } from '../backend/src/context';
import { logger, setLogLevel } from '../backend/src/lib/logger';
import { createFcmClient } from '../backend/src/push/fcm';
import { createStores } from '../backend/src/store/createStores';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

let handlerPromise: Promise<Handler> | null = null;

async function init(): Promise<Handler> {
  setLogLevel(config.logLevel);
  assertConfig();

  const { store, briefs, billing, history, analytics, kind: storeKind } = await createStores();
  const cg = new CoinGeckoClient();
  const { client: fcm, mode: pushMode } = createFcmClient(
    config.fcmServiceAccountJson,
    config.fcmProjectId,
  );

  // Vercel is request/response only: pollers and the Neon Realtime socket need a
  // long-lived process, so they stay on Fly. On-demand routes work unchanged.
  const ctx: AppContext = {
    store,
    briefs,
    billing,
    cg,
    fcm,
    history,
    analytics,
    realtime: null,
    storeKind,
    pushMode,
  };

  logger.info('vercel.app_ready', { store: storeKind, pushMode });
  return createApp(ctx);
}

async function getHandler(): Promise<Handler> {
  if (!handlerPromise) handlerPromise = init();
  return handlerPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await getHandler();
  app(req, res);
}
