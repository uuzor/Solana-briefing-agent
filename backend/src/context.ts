import type { CoinGeckoClient } from './coingecko/client';
import type { FcmClient } from './push/fcm';
import type { AnalyticsStore } from './store/analyticsStore';
import type { BillingStore } from './store/billingStore';
import type { BriefStore } from './store/briefStore';
import type { HistoryStoreLike } from './store/historyTypes';
import type { Store } from './store/store';

export interface AppContext {
  store: Store;
  briefs: BriefStore;
  billing: BillingStore;
  cg: CoinGeckoClient;
  fcm: FcmClient;
  history: HistoryStoreLike;
  analytics: AnalyticsStore;
  realtime: RealtimeFacade | null;
  storeKind: 'postgres' | 'json';
  pushMode: 'enabled' | 'dry-run';
}

export interface RealtimeFacade {
  url: string;
  db: string;
  sealWalletSnapshots(userId: string): Promise<unknown>;
  close(): void;
}
