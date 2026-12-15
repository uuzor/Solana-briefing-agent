import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { generateApiKey, hashApiKey } from '../lib/keys';
import { logger } from '../lib/logger';
import type {
  Alert,
  AlertType,
  DB,
  Device,
  Snapshot,
  TrackedWallet,
  User,
  WalletSnapshot,
  WatchlistItem,
} from './types';
import type { Store } from './store';

const emptyDb = (): DB => ({
  version: 2,
  users: {},
  devices: {},
  watchlist: {},
  alerts: {},
  wallets: {},
  walletSnapshots: {},
  snapshots: {},
});

export function snapshotKey(network: string, address: string): string {
  return `${network}:${address}`;
}

/**
 * File-backed JSON fallback with atomic writes. Used when DATABASE_URL is empty;
 * PostgresStore is the primary implementation.
 */
export class JsonStore implements Store {
  private db: DB;
  private readonly file: string;

  constructor(dir: string = config.dataDir) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'db.json');
    this.db = this.load();
  }

  private load(): DB {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8')) as Partial<DB>;
      return {
        version: 2,
        users: parsed.users ?? {},
        devices: parsed.devices ?? {},
        watchlist: parsed.watchlist ?? {},
        alerts: parsed.alerts ?? {},
        wallets: parsed.wallets ?? {},
        walletSnapshots: parsed.walletSnapshots ?? {},
        snapshots: parsed.snapshots ?? {},
      };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        logger.warn('store.load_failed', { error: String(err) });
      }
      return emptyDb();
    }
  }

  private persist(): void {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.db, null, 2));
    fs.renameSync(tmp, this.file);
  }

  // ---- users ----

  createUser(input: { walletAddress?: string; label?: string }): { user: User; apiKey: string } {
    const now = new Date().toISOString();
    const apiKey = generateApiKey();
    const user: User = {
      id: crypto.randomUUID(),
      apiKeyHash: hashApiKey(apiKey),
      walletAddress: input.walletAddress,
      label: input.label,
      createdAt: now,
      lastSeenAt: now,
    };
    this.db.users[user.id] = user;
    this.persist();
    return { user, apiKey };
  }

  findUserByApiKey(apiKey: string): User | undefined {
    const target = Buffer.from(hashApiKey(apiKey), 'hex');
    for (const user of Object.values(this.db.users)) {
      const stored = Buffer.from(user.apiKeyHash, 'hex');
      if (stored.length === target.length && crypto.timingSafeEqual(stored, target)) {
        return user;
      }
    }
    return undefined;
  }

  getUser(id: string): User | undefined {
    return this.db.users[id];
  }

  touchUser(id: string): void {
    const user = this.db.users[id];
    if (!user) return;
    user.lastSeenAt = new Date().toISOString();
    this.persist();
  }

  rotateApiKey(userId: string): string {
    const user = this.db.users[userId];
    if (!user) throw new Error('User not found');
    const apiKey = generateApiKey();
    user.apiKeyHash = hashApiKey(apiKey);
    this.persist();
    return apiKey;
  }

  // ---- watchlist ----

  addWatchlistItem(
    userId: string,
    input: { network: string; address: string; symbol?: string; name?: string; note?: string },
  ): WatchlistItem {
    const existing = Object.values(this.db.watchlist).find(
      (item) => item.userId === userId && item.network === input.network && item.address === input.address,
    );
    if (existing) {
      if (input.symbol) existing.symbol = input.symbol;
      if (input.name) existing.name = input.name;
      if (input.note !== undefined) existing.note = input.note;
      this.persist();
      return existing;
    }

    const item: WatchlistItem = {
      id: crypto.randomUUID(),
      userId,
      network: input.network,
      address: input.address,
      symbol: input.symbol,
      name: input.name,
      note: input.note,
      createdAt: new Date().toISOString(),
    };
    this.db.watchlist[item.id] = item;
    this.persist();
    return item;
  }

  listWatchlist(userId: string): WatchlistItem[] {
    return Object.values(this.db.watchlist).filter((item) => item.userId === userId);
  }

  getWatchlistItem(userId: string, id: string): WatchlistItem | undefined {
    const item = this.db.watchlist[id];
    return item && item.userId === userId ? item : undefined;
  }

  updateWatchlistItem(
    userId: string,
    id: string,
    patch: { note?: string; symbol?: string; name?: string },
  ): WatchlistItem | undefined {
    const item = this.getWatchlistItem(userId, id);
    if (!item) return undefined;
    if (patch.note !== undefined) item.note = patch.note;
    if (patch.symbol) item.symbol = patch.symbol;
    if (patch.name) item.name = patch.name;
    this.persist();
    return item;
  }

  removeWatchlistItem(userId: string, id: string): boolean {
    const item = this.getWatchlistItem(userId, id);
    if (!item) return false;
    delete this.db.watchlist[id];
    this.persist();
    return true;
  }

  // ---- devices ----

  upsertDevice(userId: string, token: string, platform?: string): Device {
    const now = new Date().toISOString();
    const existing = this.db.devices[token];
    const device: Device = existing
      ? { ...existing, userId, platform: platform ?? existing.platform, lastSeenAt: now }
      : { token, userId, platform, createdAt: now, lastSeenAt: now };
    this.db.devices[token] = device;
    this.persist();
    return device;
  }

  findDevice(userId: string, token: string): Device | undefined {
    const device = this.db.devices[token];
    return device && device.userId === userId ? device : undefined;
  }

  findDeviceOwner(token: string): string | undefined {
    return this.db.devices[token]?.userId;
  }

  listDevices(userId: string): Device[] {
    return Object.values(this.db.devices).filter((device) => device.userId === userId);
  }

  getPrimaryDevice(userId: string): Device | undefined {
    const devices = this.listDevices(userId);
    if (devices.length === 0) return undefined;
    return [...devices].sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))[0];
  }

  removeDevice(userId: string, token: string): boolean {
    const device = this.findDevice(userId, token);
    if (!device) return false;
    delete this.db.devices[token];
    this.persist();
    return true;
  }

  // ---- alerts ----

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
  ): Alert {
    const now = new Date().toISOString();
    const alert: Alert = {
      id: crypto.randomUUID(),
      userId,
      network: input.network,
      address: input.address,
      type: input.type,
      threshold: input.threshold,
      deviceToken: input.deviceToken,
      symbol: input.symbol,
      name: input.name,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    };
    this.db.alerts[alert.id] = alert;
    this.persist();
    return alert;
  }

  listAlerts(userId: string, filter?: { network?: string; address?: string }): Alert[] {
    return Object.values(this.db.alerts).filter(
      (alert) =>
        alert.userId === userId &&
        (!filter?.network || alert.network === filter.network) &&
        (!filter?.address || alert.address === filter.address),
    );
  }

  /** Worker view: every alert that belongs to a user. */
  listAllAlerts(): Alert[] {
    return Object.values(this.db.alerts).filter((alert) => Boolean(alert.userId));
  }

  getAlert(userId: string, id: string): Alert | undefined {
    const alert = this.db.alerts[id];
    return alert && alert.userId === userId ? alert : undefined;
  }

  deleteAlert(userId: string, id: string): boolean {
    const alert = this.getAlert(userId, id);
    if (!alert) return false;
    delete this.db.alerts[id];
    this.persist();
    return true;
  }

  markTriggered(id: string): void {
    const alert = this.db.alerts[id];
    if (!alert) return;
    alert.lastTriggeredAt = new Date().toISOString();
    alert.updatedAt = alert.lastTriggeredAt;
    this.persist();
  }

  countAlertsForToken(userId: string, network: string, address: string): number {
    return this.listAlerts(userId, { network, address }).length;
  }

  // ---- users (bulk / daily summary) ----

  listUsers(): User[] {
    return Object.values(this.db.users);
  }

  markDailySummary(userId: string): void {
    const user = this.db.users[userId];
    if (!user) return;
    user.lastDailySummaryAt = new Date().toISOString();
    this.persist();
  }

  // ---- tracked wallets ----

  addWallet(
    userId: string,
    input: { network: string; address: string; label?: string; deviceToken?: string },
  ): TrackedWallet {
    const existing = Object.values(this.db.wallets).find(
      (wallet) =>
        wallet.userId === userId &&
        wallet.network === input.network &&
        wallet.address === input.address,
    );
    if (existing) {
      if (input.label !== undefined) existing.label = input.label;
      if (input.deviceToken !== undefined) existing.deviceToken = input.deviceToken;
      this.persist();
      return existing;
    }

    const wallet: TrackedWallet = {
      id: crypto.randomUUID(),
      userId,
      deviceToken: input.deviceToken,
      network: input.network,
      address: input.address,
      label: input.label,
      createdAt: new Date().toISOString(),
    };
    this.db.wallets[wallet.id] = wallet;
    this.persist();
    return wallet;
  }

  listWallets(userId: string): TrackedWallet[] {
    return Object.values(this.db.wallets).filter((wallet) => wallet.userId === userId);
  }

  listWalletsForDevice(userId: string, deviceToken: string): TrackedWallet[] {
    return this.listWallets(userId).filter((wallet) => wallet.deviceToken === deviceToken);
  }

  listAllWallets(): TrackedWallet[] {
    return Object.values(this.db.wallets);
  }

  getWallet(userId: string, id: string): TrackedWallet | undefined {
    const wallet = this.db.wallets[id];
    return wallet && wallet.userId === userId ? wallet : undefined;
  }

  updateWallet(
    userId: string,
    id: string,
    patch: { label?: string; deviceToken?: string },
  ): TrackedWallet | undefined {
    const wallet = this.getWallet(userId, id);
    if (!wallet) return undefined;
    if (patch.label !== undefined) wallet.label = patch.label;
    if (patch.deviceToken !== undefined) wallet.deviceToken = patch.deviceToken;
    this.persist();
    return wallet;
  }

  removeWallet(userId: string, id: string): boolean {
    const wallet = this.getWallet(userId, id);
    if (!wallet) return false;
    delete this.db.wallets[id];
    delete this.db.walletSnapshots[id];
    this.persist();
    return true;
  }

  markWalletRefreshed(id: string): void {
    const wallet = this.db.wallets[id];
    if (!wallet) return;
    wallet.lastRefreshedAt = new Date().toISOString();
    this.persist();
  }

  markWalletActivityAlert(id: string): void {
    const wallet = this.db.wallets[id];
    if (!wallet) return;
    wallet.lastActivityAlertAt = new Date().toISOString();
    this.persist();
  }

  getWalletSnapshot(walletId: string): WalletSnapshot | undefined {
    return this.db.walletSnapshots[walletId];
  }

  setWalletSnapshot(snapshot: WalletSnapshot): void {
    this.db.walletSnapshots[snapshot.walletId] = snapshot;
    this.persist();
  }

  // ---- snapshots (shared across users) ----

  stats(): { users: number; devices: number; watchlist: number; alerts: number; wallets: number } {
    return {
      users: Object.keys(this.db.users).length,
      devices: Object.keys(this.db.devices).length,
      watchlist: Object.keys(this.db.watchlist).length,
      alerts: Object.keys(this.db.alerts).length,
      wallets: Object.keys(this.db.wallets).length,
    };
  }

  getSnapshot(network: string, address: string): Snapshot | undefined {
    return this.db.snapshots[snapshotKey(network, address)];
  }

  setSnapshot(snapshot: Snapshot): void {
    this.db.snapshots[snapshotKey(snapshot.network, snapshot.address)] = snapshot;
    this.persist();
  }
}
