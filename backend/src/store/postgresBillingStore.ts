import crypto from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  CreditLedgerEntrySchema,
  PRO_PLAN_DAYS,
  type BillingPlan,
  type BillingStatus,
  type CreditLedgerEntry,
  type CreditReason,
  type SubscriptionStatus,
} from '@tail-brief/shared';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { buildBillingStatus, type BillingSnapshot } from '../services/billing/status';
import type {
  BillingLedgerOptions,
  BillingStore,
  ConsumeCreditsInput,
  GrantCreditsInput,
} from './billingStore';

function toIso(value: unknown): string | null {
  return value ? new Date(value as string | Date).toISOString() : null;
}

function planFrom(value: unknown): BillingPlan {
  return value === 'pro' ? 'pro' : 'free';
}

function statusFrom(value: unknown): SubscriptionStatus {
  return value === 'past_due' || value === 'canceled' || value === 'expired'
    ? value
    : 'active';
}

function reasonFrom(value: unknown): CreditReason {
  return typeof value === 'string' ? (value as CreditReason) : 'adjustment';
}

function snapshotFromRow(row: any): BillingSnapshot {
  const updatedAt = [row.account_updated_at, row.sub_updated_at]
    .filter(Boolean)
    .map((value) => new Date(value).getTime());
  return {
    plan: planFrom(row.plan),
    status: statusFrom(row.status),
    creditsRemaining: Number(row.balance ?? 0),
    creditsGranted: Number(row.lifetime_granted ?? 0),
    creditsUsed: Number(row.lifetime_used ?? 0),
    periodStart: toIso(row.period_start),
    periodEnd: toIso(row.period_end),
    updatedAt: new Date(updatedAt.length > 0 ? Math.max(...updatedAt) : Date.now()).toISOString(),
  };
}

export class PostgresBillingStore implements BillingStore {
  constructor(private readonly pool: Pool) {}

  async getStatus(userId: string): Promise<BillingStatus> {
    const res = await this.pool.query(
      `SELECT a.balance, a.lifetime_granted, a.lifetime_used, a.updated_at AS account_updated_at,
              s.plan, s.status, s.period_start, s.period_end, s.updated_at AS sub_updated_at
         FROM (SELECT $1::uuid AS user_id) u
         LEFT JOIN credit_accounts a ON a.user_id = u.user_id
         LEFT JOIN subscriptions s ON s.user_id = u.user_id`,
      [userId],
    );
    return buildBillingStatus(snapshotFromRow(res.rows[0] ?? {}));
  }

  async getLedger(userId: string, opts: BillingLedgerOptions = {}): Promise<CreditLedgerEntry[]> {
    const res = await this.pool.query(
      `SELECT id, user_id, delta, reason, reference, balance_after, metadata, created_at
         FROM credit_ledger
        WHERE user_id = $1
        ORDER BY created_at DESC, id DESC
        LIMIT $2`,
      [userId, opts.limit ?? 50],
    );
    return res.rows
      .map((row) => {
        const parsed = CreditLedgerEntrySchema.safeParse({
          id: row.id,
          userId: row.user_id,
          delta: Number(row.delta),
          reason: reasonFrom(row.reason),
          reference: row.reference ?? null,
          balanceAfter: Number(row.balance_after),
          metadata: row.metadata ?? {},
          createdAt: toIso(row.created_at),
        });
        if (!parsed.success) {
          logger.warn('billing.ledger_entry_invalid', {
            userId,
            error: parsed.error.issues[0]?.message,
          });
          return undefined;
        }
        return parsed.data;
      })
      .filter((entry): entry is CreditLedgerEntry => Boolean(entry));
  }

  async grantCredits(userId: string, input: GrantCreditsInput): Promise<BillingStatus> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.ensureAccount(client, userId);
      const account = await this.lockAccount(client, userId);

      if (input.idempotencyKey && (await this.hasIdempotencyKey(client, userId, input.idempotencyKey))) {
        await client.query('COMMIT');
        return this.getStatus(userId);
      }

      const balance = account.balance + input.credits;
      const granted = account.lifetime_granted + input.credits;
      await client.query(
        `UPDATE credit_accounts
            SET balance = $2, lifetime_granted = $3, updated_at = now()
          WHERE user_id = $1`,
        [userId, balance, granted],
      );
      await this.insertLedger(client, {
        userId,
        delta: input.credits,
        reason: input.reason,
        reference: input.reference,
        idempotencyKey: input.idempotencyKey,
        balanceAfter: balance,
        metadata: input.metadata,
      });

      if (input.plan) {
        await this.upsertPlan(client, userId, input.plan, input.periodDays ?? PRO_PLAN_DAYS);
      }

      await client.query('COMMIT');
      return this.getStatus(userId);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async consumeCredits(userId: string, input: ConsumeCreditsInput): Promise<BillingStatus> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.ensureAccount(client, userId);
      const account = await this.lockAccount(client, userId);

      if (input.idempotencyKey && (await this.hasIdempotencyKey(client, userId, input.idempotencyKey))) {
        await client.query('COMMIT');
        return this.getStatus(userId);
      }

      if (account.balance < input.credits) {
        throw new AppError(
          402,
          `Need ${input.credits} credits; balance is ${account.balance}`,
          'insufficient_credits',
        );
      }

      const balance = account.balance - input.credits;
      const used = account.lifetime_used + input.credits;
      await client.query(
        `UPDATE credit_accounts
            SET balance = $2, lifetime_used = $3, updated_at = now()
          WHERE user_id = $1`,
        [userId, balance, used],
      );
      await this.insertLedger(client, {
        userId,
        delta: -input.credits,
        reason: input.reason,
        reference: input.reference,
        idempotencyKey: input.idempotencyKey,
        balanceAfter: balance,
        metadata: input.metadata,
      });

      await client.query('COMMIT');
      return this.getStatus(userId);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  private async ensureAccount(client: PoolClient, userId: string): Promise<void> {
    await client.query(
      `INSERT INTO credit_accounts (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );
  }

  private async lockAccount(
    client: PoolClient,
    userId: string,
  ): Promise<{ balance: number; lifetime_granted: number; lifetime_used: number }> {
    const res = await client.query(
      `SELECT balance, lifetime_granted, lifetime_used
         FROM credit_accounts
        WHERE user_id = $1
        FOR UPDATE`,
      [userId],
    );
    const row = res.rows[0];
    return {
      balance: Number(row.balance),
      lifetime_granted: Number(row.lifetime_granted),
      lifetime_used: Number(row.lifetime_used),
    };
  }

  private async hasIdempotencyKey(
    client: PoolClient,
    userId: string,
    idempotencyKey: string,
  ): Promise<boolean> {
    const res = await client.query(
      'SELECT 1 FROM credit_ledger WHERE user_id = $1 AND idempotency_key = $2 LIMIT 1',
      [userId, idempotencyKey],
    );
    return res.rows.length > 0;
  }

  private async insertLedger(
    client: PoolClient,
    input: {
      userId: string;
      delta: number;
      reason: CreditReason;
      reference?: string;
      idempotencyKey?: string;
      balanceAfter: number;
      metadata?: Record<string, unknown>;
    },
  ): Promise<void> {
    await client.query(
      `INSERT INTO credit_ledger
         (id, user_id, delta, reason, reference, idempotency_key, balance_after, metadata)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
      [
        crypto.randomUUID(),
        input.userId,
        input.delta,
        input.reason,
        input.reference ?? null,
        input.idempotencyKey ?? null,
        input.balanceAfter,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
  }

  private async upsertPlan(
    client: PoolClient,
    userId: string,
    plan: BillingPlan,
    periodDays: number,
  ): Promise<void> {
    await client.query(
      `INSERT INTO subscriptions
         (user_id, plan, status, provider, period_start, period_end, updated_at)
       VALUES ($1,$2,'active','admin',now(),now() + make_interval(days => $3),now())
       ON CONFLICT (user_id) DO UPDATE SET
         plan = EXCLUDED.plan,
         status = 'active',
         provider = EXCLUDED.provider,
         period_start = CASE
           WHEN subscriptions.period_end IS NOT NULL AND subscriptions.period_end > now()
             THEN subscriptions.period_start
           ELSE now()
         END,
         period_end = CASE
           WHEN subscriptions.period_end IS NOT NULL AND subscriptions.period_end > now()
             THEN subscriptions.period_end + make_interval(days => $3)
           ELSE now() + make_interval(days => $3)
         END,
         updated_at = now()`,
      [userId, plan, periodDays],
    );
  }
}
