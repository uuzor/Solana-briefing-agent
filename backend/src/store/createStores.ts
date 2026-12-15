import { config } from '../config';
import { migrate } from '../db/migrate';
import { logger } from '../lib/logger';
import type { AnalyticsStore } from './analyticsStore';
import { JsonAnalyticsStore } from './jsonAnalyticsStore';
import { PostgresAnalyticsStore } from './postgresAnalyticsStore';
import type { BillingStore } from './billingStore';
import type { BriefStore } from './briefStore';
import { HistoryStore } from './historyStore';
import type { HistoryStoreLike } from './historyTypes';
import { JsonBillingStore } from './jsonBillingStore';
import { JsonBriefStore } from './jsonBriefStore';
import { JsonStore } from './jsonStore';
import { createPool } from './pg';
import { PostgresBillingStore } from './postgresBillingStore';
import { PostgresBriefStore } from './postgresBriefStore';
import { PostgresHistoryStore } from './postgresHistoryStore';
import { PostgresStore } from './postgresStore';
import type { Store } from './store';

export interface Stores {
  store: Store;
  briefs: BriefStore;
  billing: BillingStore;
  history: HistoryStoreLike;
  analytics: AnalyticsStore;
  kind: 'postgres' | 'json';
  close: () => Promise<void>;
}

export async function createStores(): Promise<Stores> {
  if (!config.databaseUrl) {
    logger.warn('store.json_fallback', { reason: 'DATABASE_URL is not set' });
    return {
      store: new JsonStore(),
      briefs: new JsonBriefStore(),
      billing: new JsonBillingStore(),
      history: new HistoryStore(),
      analytics: new JsonAnalyticsStore(),
      kind: 'json',
      close: async () => {},
    };
  }

  await migrate();
  const pool = createPool(config.databaseUrl);
  logger.info('store.postgres_ready', { database: new URL(config.databaseUrl).pathname.slice(1) });
  return {
    store: new PostgresStore(pool),
    briefs: new PostgresBriefStore(pool),
    billing: new PostgresBillingStore(pool),
    history: new PostgresHistoryStore(pool),
    analytics: new PostgresAnalyticsStore(pool),
    kind: 'postgres',
    close: async () => {
      await pool.end();
    },
  };
}
