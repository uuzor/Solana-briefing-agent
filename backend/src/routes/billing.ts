import crypto from 'node:crypto';
import { Router, type Request } from 'express';
import {
  BillingLedgerQuerySchema,
  ConsumeCreditsRequestSchema,
  GrantCreditsRequestSchema,
} from '@tail-brief/shared';
import { config } from '../config';
import type { AppContext } from '../context';
import { requireUser } from '../lib/auth';
import { AppError } from '../lib/errors';

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function assertBillingAdmin(req: Request): void {
  if (!config.billingAdminSecret) {
    throw new AppError(404, 'Billing admin is disabled', 'not_found');
  }
  const provided = req.header('x-billing-admin-secret') ?? '';
  if (!safeEqual(provided, config.billingAdminSecret)) {
    throw new AppError(401, 'Invalid billing admin secret', 'invalid_billing_admin_secret');
  }
}

export function billingRouter(ctx: AppContext): Router {
  const router = Router();
  const auth = requireUser(ctx.store);

  router.get('/status', auth, async (req, res, next) => {
    try {
      res.json(await ctx.billing.getStatus(req.user!.id));
    } catch (err) {
      next(err);
    }
  });

  router.get('/ledger', auth, async (req, res, next) => {
    try {
      const query = BillingLedgerQuerySchema.parse(req.query);
      const items = await ctx.billing.getLedger(req.user!.id, { limit: query.limit });
      res.json({ items, nextCursor: null });
    } catch (err) {
      next(err);
    }
  });

  // Demo/admin path until USDC verification lands. Disabled unless BILLING_ADMIN_SECRET is set.
  router.post('/grant', auth, async (req, res, next) => {
    try {
      assertBillingAdmin(req);
      const input = GrantCreditsRequestSchema.parse(req.body ?? {});
      const requestedCredits = (req.body as { credits?: unknown } | undefined)?.credits;
      const credits =
        requestedCredits === undefined ? config.billingProCredits : input.credits;
      const status = await ctx.billing.grantCredits(req.user!.id, {
        credits,
        reason: input.reason,
        reference: input.reference,
        idempotencyKey: input.idempotencyKey,
        plan: input.plan,
        periodDays: input.plan ? input.periodDays ?? config.billingProDays : undefined,
        metadata: { grantedBy: 'billing_admin' },
      });
      res.status(201).json(status);
    } catch (err) {
      next(err);
    }
  });

  // Called by the AI narrative route with a per-brief idempotency key.
  router.post('/consume', auth, async (req, res, next) => {
    try {
      const input = ConsumeCreditsRequestSchema.parse(req.body ?? {});
      const status = await ctx.billing.consumeCredits(req.user!.id, {
        credits: input.credits,
        reason: input.reason,
        reference: input.reference,
        idempotencyKey: input.idempotencyKey,
        metadata: { consumedBy: 'api' },
      });
      res.json(status);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
