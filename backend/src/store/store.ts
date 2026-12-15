import type {
  Alert,
  AlertType,
  Device,
  Snapshot,
  TrackedWallet,
  User,
  WalletSnapshot,
  WatchlistItem,
} from './types';

export type Awaitable<T> = T | Promise<T>;

export interface StoreStats {
  users: number;
  devices: number;
  watchlist: number;
  alerts: number;
  wallets: number;
}

export interface Store {
  // users
  createUser(input: { walletAddress?: string; label?: string }): Awaitable<{ user: User; apiKey: string }>;
  findUserByApiKey(apiKey: string): Awaitable<User | undefined>;
  getUser(id: string): Awaitable<User | undefined>;
  touchUser(id: string): Awaitable<void>;
  rotateApiKey(userId: string): Awaitable<string>;
  listUsers(): Awaitable<User[]>;
  markDailySummary(userId: string): Awaitable<void>;

  // watchlist
  addWatchlistItem(
    userId: string,
    input: { network: string; address: string; symbol?: string; name?: string; note?: string },
  ): Awaitable<WatchlistItem>;
  listWatchlist(userId: string): Awaitable<WatchlistItem[]>;
  getWatchlistItem(userId: string, id: string): Awaitable<WatchlistItem | undefined>;
  updateWatchlistItem(
    userId: string,
    id: string,
    patch: { note?: string; symbol?: string; name?: string },
  ): Awaitable<WatchlistItem | undefined>;
  removeWatchlistItem(userId: string, id: string): Awaitable<boolean>;

  // devices
  upsertDevice(userId: string, token: string, platform?: string): Awaitable<Device>;
  findDevice(userId: string, token: string): Awaitable<Device | undefined>;
  findDeviceOwner(token: string): Awaitable<string | undefined>;
  listDevices(userId: string): Awaitable<Device[]>;
  getPrimaryDevice(userId: string): Awaitable<Device | undefined>;
  removeDevice(userId: string, token: string): Awaitable<boolean>;

  // alerts
  createAlert(
    userId: string,
    input: {
      network: string;
      address: string;
      type: AlertType;
      threshold?: number;
      deviceToken: string;
      symbol?: string;
      name?: string;
    },
  ): Awaitable<Alert>;
  listAlerts(userId: string, filter?: { network?: string; address?: string }): Awaitable<Alert[]>;
  listAllAlerts(): Awaitable<Alert[]>;
  getAlert(userId: string, id: string): Awaitable<Alert | undefined>;
  deleteAlert(userId: string, id: string): Awaitable<boolean>;
  markTriggered(id: string): Awaitable<void>;
  countAlertsForToken(userId: string, network: string, address: string): Awaitable<number>;

  // tracked wallets
  addWallet(
    userId: string,
    input: { network: string; address: string; label?: string; deviceToken?: string },
  ): Awaitable<TrackedWallet>;
  listWallets(userId: string): Awaitable<TrackedWallet[]>;
  listWalletsForDevice(userId: string, deviceToken: string): Awaitable<TrackedWallet[]>;
  listAllWallets(): Awaitable<TrackedWallet[]>;
  getWallet(userId: string, id: string): Awaitable<TrackedWallet | undefined>;
  updateWallet(
    userId: string,
    id: string,
    patch: { label?: string; deviceToken?: string },
  ): Awaitable<TrackedWallet | undefined>;
  removeWallet(userId: string, id: string): Awaitable<boolean>;
  markWalletRefreshed(id: string): Awaitable<void>;
  markWalletActivityAlert(id: string): Awaitable<void>;
  getWalletSnapshot(walletId: string): Awaitable<WalletSnapshot | undefined>;
  setWalletSnapshot(snapshot: WalletSnapshot): Awaitable<void>;

  // shared token snapshots + counts
  stats(): Awaitable<StoreStats>;
  getSnapshot(network: string, address: string): Awaitable<Snapshot | undefined>;
  setSnapshot(snapshot: Snapshot): Awaitable<void>;

  close?(): Promise<void>;
}
