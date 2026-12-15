import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { generateApiKey, hashApiKey } from '../lib/keys';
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
import type { Store, StoreStats } from './store';

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}

function isoOpt(value: unknown): string | undefined {
  return value == null ? undefined : iso(value);
}

function json<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

function snapshotKey(network: string, address: string): string {
  return `${network}:${address}`;
}

const mapUser = (r: any): User => ({
  id: r.id,
  apiKeyHash: r.api_key_hash,
  walletAddress: r.wallet_address ?? undefined,
  label: r.label ?? undefined,
  createdAt: iso(r.created_at),
  lastSeenAt: iso(r.last_seen_at),
  lastDailySummaryAt: isoOpt(r.last_daily_summary_at),
});

const mapWatchlist = (r: any): WatchlistItem => ({
  id: r.id,
  userId: r.user_id,
  network: r.network,
  address: r.address,
  symbol: r.symbol ?? undefined,
  name: r.name ?? undefined,
  note: r.note ?? undefined,
  createdAt: iso(r.created_at),
});

const mapDevice = (r: any): Device => ({
  token: r.token,
  userId: r.user_id,
  platform: r.platform ?? undefined,
  createdAt: iso(r.created_at),
  lastSeenAt: iso(r.last_seen_at),
});

const mapAlert = (r: any): Alert => ({
  id: r.id,
  userId: r.user_id,
  network: r.network,
  address: r.address,
  type: r.type as AlertType,
  threshold: r.threshold == null ? undefined : Number(r.threshold),
  deviceToken: r.device_token,
  symbol: r.symbol ?? undefined,
  name: r.name ?? undefined,
  enabled: Boolean(r.enabled),
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
  lastTriggeredAt: isoOpt(r.last_triggered_at),
});

const mapWallet = (r: any): TrackedWallet => ({
  id: r.id,
  userId: r.user_id,
  deviceToken: r.device_token ?? undefined,
  network: r.network,
  address: r.address,
  label: r.label ?? undefined,
  createdAt: iso(r.created_at),
  lastRefreshedAt: isoOpt(r.last_refreshed_at),
  lastActivityAlertAt: isoOpt(r.last_activity_alert_at),
});

const mapWalletSnapshot = (r: any): WalletSnapshot => ({
  walletId: r.wallet_id,
  userId: r.user_id,
  network: r.network,
  address: r.address,
  totalValueUsd: Number(r.total_value_usd),
  change24hUsd: Number(r.change_24h_usd),
  change24hPct: Number(r.change_24h_pct),
  holdingsCount: Number(r.holdings_count),
  realizedPnlUsd: Number(r.realized_pnl_usd ?? 0),
  unrealizedPnlUsd: Number(r.unrealized_pnl_usd ?? 0),
  tokens: json(r.tokens, []),
  recentTrades: json(r.recent_trades, []),
  at: iso(r.at),
});

const mapSnapshot = (r: any): Snapshot => ({
  network: r.network,
  address: r.address,
  mintAuthority: Boolean(r.mint_authority),
  freezeAuthority: Boolean(r.freeze_authority),
  top10Pct: Number(r.top10_pct),
  liquidityUsd: Number(r.liquidity_usd),
  priceUsd: Number(r.price_usd),
  holdersCount: Number(r.holders_count),
  at: iso(r.at),
});

export class PostgresStore implements Store {
  constructor(private readonly pool: Pool) {}

  async close(): Promise<void> {
    await this.pool.end();
  }

  // ---- users ----

  async createUser(input: { walletAddress?: string; label?: string }): Promise<{ user: User; apiKey: string }> {
    const apiKey = generateApiKey();
    const now = new Date().toISOString();
    const res = await this.pool.query(
      `INSERT INTO users (id, api_key_hash, wallet_address, label, created_at, last_seen_at)
       VALUES ($1, $2, $3, $4, $5, $5) RETURNING *`,
      [crypto.randomUUID(), hashApiKey(apiKey), input.walletAddress ?? null, input.label ?? null, now],
    );
    return { user: mapUser(res.rows[0]), apiKey };
  }

  async findUserByApiKey(apiKey: string): Promise<User | undefined> {
    const res = await this.pool.query('SELECT * FROM users WHERE api_key_hash = $1 LIMIT 1', [
      hashApiKey(apiKey),
    ]);
    return res.rows[0] ? mapUser(res.rows[0]) : undefined;
  }

  async getUser(id: string): Promise<User | undefined> {
    const res = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return res.rows[0] ? mapUser(res.rows[0]) : undefined;
  }

  async touchUser(id: string): Promise<void> {
    const now = new Date().toISOString();
    await this.pool.query(
      `UPDATE users SET last_seen_at = $2
       WHERE id = $1 AND last_seen_at < $2::timestamptz - interval '60 seconds'`,
      [id, now],
    );
  }

  async rotateApiKey(userId: string): Promise<string> {
    const apiKey = generateApiKey();
    const res = await this.pool.query(
      'UPDATE users SET api_key_hash = $2 WHERE id = $1 RETURNING id',
      [userId, hashApiKey(apiKey)],
    );
    if ((res.rowCount ?? 0) === 0) throw new Error('User not found');
    return apiKey;
  }

  async listUsers(): Promise<User[]> {
    const res = await this.pool.query('SELECT * FROM users ORDER BY created_at');
    return res.rows.map(mapUser);
  }

  async markDailySummary(userId: string): Promise<void> {
    await this.pool.query('UPDATE users SET last_daily_summary_at = $2 WHERE id = $1', [
      userId,
      new Date().toISOString(),
    ]);
  }

  // ---- watchlist ----

  async addWatchlistItem(
    userId: string,
    input: { network: string; address: string; symbol?: string; name?: string; note?: string },
  ): Promise<WatchlistItem> {
    const res = await this.pool.query(
      `INSERT INTO watchlist (id, user_id, network, address, symbol, name, note, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (user_id, network, address) DO UPDATE SET
         symbol = COALESCE(EXCLUDED.symbol, watchlist.symbol),
         name = COALESCE(EXCLUDED.name, watchlist.name),
         note = COALESCE(EXCLUDED.note, watchlist.note)
       RETURNING *`,
      [
        crypto.randomUUID(),
        userId,
        input.network,
        input.address,
        input.symbol ?? null,
        input.name ?? null,
        input.note ?? null,
        new Date().toISOString(),
      ],
    );
    return mapWatchlist(res.rows[0]);
  }

  async listWatchlist(userId: string): Promise<WatchlistItem[]> {
    const res = await this.pool.query(
      'SELECT * FROM watchlist WHERE user_id = $1 ORDER BY created_at',
      [userId],
    );
    return res.rows.map(mapWatchlist);
  }

  async getWatchlistItem(userId: string, id: string): Promise<WatchlistItem | undefined> {
    const res = await this.pool.query('SELECT * FROM watchlist WHERE user_id = $1 AND id = $2', [
      userId,
      id,
    ]);
    return res.rows[0] ? mapWatchlist(res.rows[0]) : undefined;
  }

  async updateWatchlistItem(
    userId: string,
    id: string,
    patch: { note?: string; symbol?: string; name?: string },
  ): Promise<WatchlistItem | undefined> {
    const current = await this.getWatchlistItem(userId, id);
    if (!current) return undefined;
    const next = {
      note: patch.note !== undefined ? patch.note : current.note,
      symbol: patch.symbol ?? current.symbol,
      name: patch.name ?? current.name,
    };
    const res = await this.pool.query(
      `UPDATE watchlist SET note = $3, symbol = $4, name = $5
       WHERE user_id = $1 AND id = $2 RETURNING *`,
      [userId, id, next.note ?? null, next.symbol ?? null, next.name ?? null],
    );
    return res.rows[0] ? mapWatchlist(res.rows[0]) : undefined;
  }

  async removeWatchlistItem(userId: string, id: string): Promise<boolean> {
    const res = await this.pool.query(
      'DELETE FROM watchlist WHERE user_id = $1 AND id = $2 RETURNING id',
      [userId, id],
    );
    return (res.rowCount ?? 0) > 0;
  }

  // ---- devices ----

  async upsertDevice(userId: string, token: string, platform?: string): Promise<Device> {
    const now = new Date().toISOString();
    const res = await this.pool.query(
      `INSERT INTO devices (token, user_id, platform, created_at, last_seen_at)
       VALUES ($1, $2, $3, $4, $4)
       ON CONFLICT (token) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         platform = COALESCE(EXCLUDED.platform, devices.platform),
         last_seen_at = EXCLUDED.last_seen_at
       RETURNING *`,
      [token, userId, platform ?? null, now],
    );
    return mapDevice(res.rows[0]);
  }

  async findDevice(userId: string, token: string): Promise<Device | undefined> {
    const res = await this.pool.query(
      'SELECT * FROM devices WHERE user_id = $1 AND token = $2',
      [userId, token],
    );
    return res.rows[0] ? mapDevice(res.rows[0]) : undefined;
  }

  async findDeviceOwner(token: string): Promise<string | undefined> {
    const res = await this.pool.query('SELECT user_id FROM devices WHERE token = $1', [token]);
    return res.rows[0]?.user_id;
  }

  async listDevices(userId: string): Promise<Device[]> {
    const res = await this.pool.query(
      'SELECT * FROM devices WHERE user_id = $1 ORDER BY last_seen_at DESC',
      [userId],
    );
    return res.rows.map(mapDevice);
  }

  async getPrimaryDevice(userId: string): Promise<Device | undefined> {
    const res = await this.pool.query(
      'SELECT * FROM devices WHERE user_id = $1 ORDER BY last_seen_at DESC LIMIT 1',
      [userId],
    );
    return res.rows[0] ? mapDevice(res.rows[0]) : undefined;
  }

  async removeDevice(userId: string, token: string): Promise<boolean> {
    const res = await this.pool.query(
      'DELETE FROM devices WHERE user_id = $1 AND token = $2 RETURNING token',
      [userId, token],
    );
    return (res.rowCount ?? 0) > 0;
  }

  // ---- alerts ----

  async createAlert(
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
  ): Promise<Alert> {
    const now = new Date().toISOString();
    const res = await this.pool.query(
      `INSERT INTO alerts
         (id, user_id, network, address, type, threshold, device_token, symbol, name, enabled, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, $10, $10)
       RETURNING *`,
      [
        crypto.randomUUID(),
        userId,
        input.network,
        input.address,
        input.type,
        input.threshold ?? null,
        input.deviceToken,
        input.symbol ?? null,
        input.name ?? null,
        now,
      ],
    );
    return mapAlert(res.rows[0]);
  }

  async listAlerts(
    userId: string,
    filter?: { network?: string; address?: string },
  ): Promise<Alert[]> {
    const params: unknown[] = [userId];
    let sql = 'SELECT * FROM alerts WHERE user_id = $1';
    if (filter?.network) {
      params.push(filter.network);
      sql += ` AND network = $${params.length}`;
    }
    if (filter?.address) {
      params.push(filter.address);
      sql += ` AND address = $${params.length}`;
    }
    sql += ' ORDER BY created_at DESC';
    const res = await this.pool.query(sql, params);
    return res.rows.map(mapAlert);
  }

  async listAllAlerts(): Promise<Alert[]> {
    const res = await this.pool.query('SELECT * FROM alerts ORDER BY created_at DESC');
    return res.rows.map(mapAlert);
  }

  async getAlert(userId: string, id: string): Promise<Alert | undefined> {
    const res = await this.pool.query('SELECT * FROM alerts WHERE user_id = $1 AND id = $2', [
      userId,
      id,
    ]);
    return res.rows[0] ? mapAlert(res.rows[0]) : undefined;
  }

  async deleteAlert(userId: string, id: string): Promise<boolean> {
    const res = await this.pool.query(
      'DELETE FROM alerts WHERE user_id = $1 AND id = $2 RETURNING id',
      [userId, id],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async markTriggered(id: string): Promise<void> {
    const now = new Date().toISOString();
    await this.pool.query(
      'UPDATE alerts SET last_triggered_at = $2, updated_at = $2 WHERE id = $1',
      [id, now],
    );
  }

  async countAlertsForToken(userId: string, network: string, address: string): Promise<number> {
    const res = await this.pool.query(
      'SELECT count(*)::int AS count FROM alerts WHERE user_id = $1 AND network = $2 AND address = $3',
      [userId, network, address],
    );
    return Number(res.rows[0]?.count ?? 0);
  }

  // ---- tracked wallets ----

  async addWallet(
    userId: string,
    input: { network: string; address: string; label?: string; deviceToken?: string },
  ): Promise<TrackedWallet> {
    const res = await this.pool.query(
      `INSERT INTO wallets (id, user_id, device_token, network, address, label, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id, network, address) DO UPDATE SET
         device_token = COALESCE(EXCLUDED.device_token, wallets.device_token),
         label = COALESCE(EXCLUDED.label, wallets.label)
       RETURNING *`,
      [
        crypto.randomUUID(),
        userId,
        input.deviceToken ?? null,
        input.network,
        input.address,
        input.label ?? null,
        new Date().toISOString(),
      ],
    );
    return mapWallet(res.rows[0]);
  }

  async listWallets(userId: string): Promise<TrackedWallet[]> {
    const res = await this.pool.query(
      'SELECT * FROM wallets WHERE user_id = $1 ORDER BY created_at',
      [userId],
    );
    return res.rows.map(mapWallet);
  }

  async listWalletsForDevice(userId: string, deviceToken: string): Promise<TrackedWallet[]> {
    const res = await this.pool.query(
      'SELECT * FROM wallets WHERE user_id = $1 AND device_token = $2 ORDER BY created_at',
      [userId, deviceToken],
    );
    return res.rows.map(mapWallet);
  }

  async listAllWallets(): Promise<TrackedWallet[]> {
    const res = await this.pool.query('SELECT * FROM wallets ORDER BY created_at');
    return res.rows.map(mapWallet);
  }

  async getWallet(userId: string, id: string): Promise<TrackedWallet | undefined> {
    const res = await this.pool.query('SELECT * FROM wallets WHERE user_id = $1 AND id = $2', [
      userId,
      id,
    ]);
    return res.rows[0] ? mapWallet(res.rows[0]) : undefined;
  }

  async updateWallet(
    userId: string,
    id: string,
    patch: { label?: string; deviceToken?: string },
  ): Promise<TrackedWallet | undefined> {
    const current = await this.getWallet(userId, id);
    if (!current) return undefined;
    const next = {
      label: patch.label !== undefined ? patch.label : current.label,
      deviceToken: patch.deviceToken !== undefined ? patch.deviceToken : current.deviceToken,
    };
    const res = await this.pool.query(
      `UPDATE wallets SET label = $3, device_token = $4
       WHERE user_id = $1 AND id = $2 RETURNING *`,
      [userId, id, next.label ?? null, next.deviceToken ?? null],
    );
    return res.rows[0] ? mapWallet(res.rows[0]) : undefined;
  }

  async removeWallet(userId: string, id: string): Promise<boolean> {
    const res = await this.pool.query(
      'DELETE FROM wallets WHERE user_id = $1 AND id = $2 RETURNING id',
      [userId, id],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async markWalletRefreshed(id: string): Promise<void> {
    await this.pool.query('UPDATE wallets SET last_refreshed_at = $2 WHERE id = $1', [
      id,
      new Date().toISOString(),
    ]);
  }

  async markWalletActivityAlert(id: string): Promise<void> {
    await this.pool.query('UPDATE wallets SET last_activity_alert_at = $2 WHERE id = $1', [
      id,
      new Date().toISOString(),
    ]);
  }

  async getWalletSnapshot(walletId: string): Promise<WalletSnapshot | undefined> {
    const res = await this.pool.query('SELECT * FROM wallet_snapshots WHERE wallet_id = $1', [
      walletId,
    ]);
    return res.rows[0] ? mapWalletSnapshot(res.rows[0]) : undefined;
  }

  async setWalletSnapshot(snapshot: WalletSnapshot): Promise<void> {
    await this.pool.query(
      `INSERT INTO wallet_snapshots
         (wallet_id, user_id, network, address, total_value_usd, change_24h_usd, change_24h_pct,
          holdings_count, realized_pnl_usd, unrealized_pnl_usd, tokens, recent_trades, at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13)
       ON CONFLICT (wallet_id) DO UPDATE SET
         user_id = EXCLUDED.user_id, network = EXCLUDED.network, address = EXCLUDED.address,
         total_value_usd = EXCLUDED.total_value_usd, change_24h_usd = EXCLUDED.change_24h_usd,
         change_24h_pct = EXCLUDED.change_24h_pct, holdings_count = EXCLUDED.holdings_count,
         realized_pnl_usd = EXCLUDED.realized_pnl_usd,
         unrealized_pnl_usd = EXCLUDED.unrealized_pnl_usd,
         tokens = EXCLUDED.tokens, recent_trades = EXCLUDED.recent_trades, at = EXCLUDED.at`,
      [
        snapshot.walletId,
        snapshot.userId,
        snapshot.network,
        snapshot.address,
        snapshot.totalValueUsd,
        snapshot.change24hUsd,
        snapshot.change24hPct,
        snapshot.holdingsCount,
        snapshot.realizedPnlUsd,
        snapshot.unrealizedPnlUsd,
        JSON.stringify(snapshot.tokens),
        JSON.stringify(snapshot.recentTrades),
        snapshot.at,
      ],
    );
  }

  // ---- shared token snapshots + counts ----

  async stats(): Promise<StoreStats> {
    const res = await this.pool.query(
      `SELECT
         (SELECT count(*) FROM users)::int AS users,
         (SELECT count(*) FROM devices)::int AS devices,
         (SELECT count(*) FROM watchlist)::int AS watchlist,
         (SELECT count(*) FROM alerts)::int AS alerts,
         (SELECT count(*) FROM wallets)::int AS wallets`,
    );
    const row = res.rows[0];
    return {
      users: Number(row.users),
      devices: Number(row.devices),
      watchlist: Number(row.watchlist),
      alerts: Number(row.alerts),
      wallets: Number(row.wallets),
    };
  }

  async getSnapshot(network: string, address: string): Promise<Snapshot | undefined> {
    const res = await this.pool.query('SELECT * FROM token_snapshots WHERE key = $1', [
      snapshotKey(network, address),
    ]);
    return res.rows[0] ? mapSnapshot(res.rows[0]) : undefined;
  }

  async setSnapshot(snapshot: Snapshot): Promise<void> {
    await this.pool.query(
      `INSERT INTO token_snapshots
         (key, network, address, mint_authority, freeze_authority, top10_pct,
          liquidity_usd, price_usd, holders_count, at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (key) DO UPDATE SET
         network = EXCLUDED.network, address = EXCLUDED.address,
         mint_authority = EXCLUDED.mint_authority, freeze_authority = EXCLUDED.freeze_authority,
         top10_pct = EXCLUDED.top10_pct, liquidity_usd = EXCLUDED.liquidity_usd,
         price_usd = EXCLUDED.price_usd, holders_count = EXCLUDED.holders_count, at = EXCLUDED.at`,
      [
        snapshotKey(snapshot.network, snapshot.address),
        snapshot.network,
        snapshot.address,
        snapshot.mintAuthority,
        snapshot.freezeAuthority,
        snapshot.top10Pct,
        snapshot.liquidityUsd,
        snapshot.priceUsd,
        snapshot.holdersCount,
        snapshot.at,
      ],
    );
  }
}
