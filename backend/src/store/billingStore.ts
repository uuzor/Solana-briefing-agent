import type {
  BillingPlan,
  BillingStatus,
  CreditLedgerEntry,
  CreditReason,
} from '@tail-brief/shared';

export interface BillingLedgerOptions {
  limit?: number;
}

export interface GrantCreditsInput {
  credits: number;
  reason: CreditReason;
  reference?: string;
  idempotencyKey?: string;
  plan?: BillingPlan;
  periodDays?: number;
  metadata?: Record<string, unknown>;
}

export interface ConsumeCreditsInput {
  credits: number;
  reason: CreditReason;
  reference?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}

export interface BillingStore {
  getStatus(userId: string): Promise<BillingStatus>;
  getLedger(userId: string, opts?: BillingLedgerOptions): Promise<CreditLedgerEntry[]>;
  grantCredits(userId: string, input: GrantCreditsInput): Promise<BillingStatus>;
  consumeCredits(userId: string, input: ConsumeCreditsInput): Promise<BillingStatus>;
}
