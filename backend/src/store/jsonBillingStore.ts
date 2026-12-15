import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CreditLedgerEntrySchema,
  PRO_PLAN_DAYS,
  type BillingPlan,
  type BillingStatus,
  type CreditLedgerEntry,
  type CreditReason,
  type SubscriptionStatus,
} from '@tail-brief/shared';
import { config } from '../config';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { buildBillingStatus } from '../services/billing/status';
import type {
  BillingLedgerOptions,
  BillingStore,
  ConsumeCreditsInput,
  GrantCreditsInput,
} from './billingStore';

interface StoredAccount {
  balance: number;
  lifetimeGranted: number;
  lifetimeUsed: number;
  updatedAt: string;
}

interface StoredSubscription {
  plan: BillingPlan;
  status: SubscriptionStatus;
  provider?: string;
  periodStart?: string;
  periodEnd?: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredLedgerEntry {
  id: string;
  userId: string;
  delta: number;
  reason: CreditReason;
  reference?: string | null;
  idempotencyKey?: string | null;
  balanceAfter: number;
  metadata: Record<string, unknown>;
  createdAt: string;
}

interface BillingFile {
  version: 1;
  accounts: Record<string, StoredAccount>;
  subscriptions: Record<string, StoredSubscription>;
  ledger: StoredLedgerEntry[];
}

function emptyFile(): BillingFile {
  return { version: 1, accounts: {}, subscriptions: {}, ledger: [] };
}

function readJson(file: string): BillingFile {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<BillingFile>;
    return {
      version: 1,
      accounts: parsed.accounts ?? {},
      subscriptions: parsed.subscriptions ?? {},
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
    };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn('billing.file_load_failed', { file, error: String(err) });
    }
    return emptyFile();
  }
}

function writeJson(file: string, value: unknown): void {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

function addDays(value: Date, days: number): Date {
  const next = new Date(value);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export class JsonBillingStore implements BillingStore {
  private readonly file: string;
  private data: BillingFile;

  constructor(dir: string = config.dataDir) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'billing.json');
    this.data = readJson(this.file);
  }

  async getStatus(userId: string): Promise<BillingStatus> {
    const account = this.data.accounts[userId];
    const subscription = this.data.subscriptions[userId];
    return buildBillingStatus({
      plan: subscription?.plan ?? 'free',
      status: subscription?.status ?? 'active',
      creditsRemaining: account?.balance ?? 0,
      creditsGranted: account?.lifetimeGranted ?? 0,
      creditsUsed: account?.lifetimeUsed ?? 0,
      periodStart: subscription?.periodStart ?? null,
      periodEnd: subscription?.periodEnd ?? null,
      updatedAt:
        [account?.updatedAt, subscription?.updatedAt]
          .filter((value): value is string => Boolean(value))
          .sort()
          .at(-1) ?? new Date().toISOString(),
    });
  }

  async getLedger(userId: string, opts: BillingLedgerOptions = {}): Promise<CreditLedgerEntry[]> {
    return this.data.ledger
      .filter((entry) => entry.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id))
      .slice(0, opts.limit ?? 50)
      .map((entry) => {
        const parsed = CreditLedgerEntrySchema.safeParse(entry);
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
    const account = this.ensureAccount(userId);
    if (input.idempotencyKey && this.findByIdempotencyKey(userId, input.idempotencyKey)) {
      return this.getStatus(userId);
    }

    const now = new Date().toISOString();
    account.balance += input.credits;
    account.lifetimeGranted += input.credits;
    account.updatedAt = now;
    this.data.ledger.push({
      id: crypto.randomUUID(),
      userId,
      delta: input.credits,
      reason: input.reason,
      reference: input.reference ?? null,
      idempotencyKey: input.idempotencyKey ?? null,
      balanceAfter: account.balance,
      metadata: input.metadata ?? {},
      createdAt: now,
    });

    if (input.plan) {
      this.upsertPlan(userId, input.plan, input.periodDays ?? PRO_PLAN_DAYS, now);
    }

    this.persist();
    return this.getStatus(userId);
  }

  async consumeCredits(userId: string, input: ConsumeCreditsInput): Promise<BillingStatus> {
    const account = this.ensureAccount(userId);
    if (input.idempotencyKey && this.findByIdempotencyKey(userId, input.idempotencyKey)) {
      return this.getStatus(userId);
    }
    if (account.balance < input.credits) {
      throw new AppError(
        402,
        `Need ${input.credits} credits; balance is ${account.balance}`,
        'insufficient_credits',
      );
    }

    const now = new Date().toISOString();
    account.balance -= input.credits;
    account.lifetimeUsed += input.credits;
    account.updatedAt = now;
    this.data.ledger.push({
      id: crypto.randomUUID(),
      userId,
      delta: -input.credits,
      reason: input.reason,
      reference: input.reference ?? null,
      idempotencyKey: input.idempotencyKey ?? null,
      balanceAfter: account.balance,
      metadata: input.metadata ?? {},
      createdAt: now,
    });
    this.persist();
    return this.getStatus(userId);
  }

  private ensureAccount(userId: string): StoredAccount {
    const existing = this.data.accounts[userId];
    if (existing) return existing;
    const account: StoredAccount = {
      balance: 0,
      lifetimeGranted: 0,
      lifetimeUsed: 0,
      updatedAt: new Date().toISOString(),
    };
    this.data.accounts[userId] = account;
    return account;
  }

  private findByIdempotencyKey(userId: string, key: string): StoredLedgerEntry | undefined {
    return this.data.ledger.find(
      (entry) => entry.userId === userId && entry.idempotencyKey === key,
    );
  }

  private upsertPlan(userId: string, plan: BillingPlan, periodDays: number, nowIso: string): void {
    const now = new Date(nowIso);
    const existing = this.data.subscriptions[userId];
    const extendsCurrent =
      existing?.periodEnd !== undefined && Date.parse(existing.periodEnd) > now.getTime();
    const start = extendsCurrent && existing?.periodStart ? new Date(existing.periodStart) : now;
    const end = extendsCurrent && existing?.periodEnd ? new Date(existing.periodEnd) : now;

    this.data.subscriptions[userId] = {
      plan,
      status: 'active',
      provider: 'admin',
      periodStart: start.toISOString(),
      periodEnd: addDays(end, periodDays).toISOString(),
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
  }

  private persist(): void {
    writeJson(this.file, this.data);
  }
}
