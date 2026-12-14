import type { CoinGeckoClient } from './coingecko/client';
import type { FcmClient } from './push/fcm';
import type { JsonStore } from './store/jsonStore';

export interface AppContext {
  store: JsonStore;
  cg: CoinGeckoClient;
  fcm: FcmClient;
  pushMode: 'enabled' | 'dry-run';
}
