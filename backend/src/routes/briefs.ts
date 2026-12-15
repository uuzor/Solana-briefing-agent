import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  AiRunSchema,
  BriefListQuerySchema,
  BriefNarrativeSchema,
  BriefNarrativeUpdateSchema,
  CreateBriefRequestSchema,
  type AiRun,
} from '@tail-brief/shared';
import type { AppContext } from '../context';
import { requireUser } from '../lib/auth';
import { AppError } from '../lib/errors';
import { collectBrief } from '../services/briefs/collector';

const briefIdSchema = z.string().uuid();

export function briefsRouter(ctx: AppContext): Router {
  const router = Router();
  router.use(requireUser(ctx.store));

  router.post('/', async (req, res, next) => {
    try {
      const input = CreateBriefRequestSchema.parse(req.body ?? {});
      const brief = await collectBrief(
        { store: ctx.store, briefs: ctx.briefs, cg: ctx.cg },
        req.user!.id,
        { walletId: input.walletId, kind: input.kind },
      );
      res.status(201).json(brief);
    } catch (err) {
      next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const query = BriefListQuerySchema.parse(req.query);
      const items = await ctx.briefs.listBriefs(req.user!.id, {
        limit: query.limit,
        status: query.status,
        kind: query.kind,
      });
      res.json({ items, nextCursor: null });
    } catch (err) {
      next(err);
    }
  });

  router.get('/latest', async (req, res, next) => {
    try {
      const brief = await ctx.briefs.getLatestBrief(req.user!.id);
      if (!brief) throw new AppError(404, 'No briefs yet', 'not_found');
      res.json(brief);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const id = briefIdSchema.parse(req.params.id);
      const brief = await ctx.briefs.getBrief(req.user!.id, id);
      if (!brief) throw new AppError(404, 'Brief not found', 'not_found');
      res.json(brief);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id/narrative', async (req, res, next) => {
    try {
      const id = briefIdSchema.parse(req.params.id);
      const input = BriefNarrativeUpdateSchema.parse(req.body ?? {});
      const narrative = BriefNarrativeSchema.parse({
        summary: input.summary,
        items: input.items,
      });
      const brief = await ctx.briefs.updateBriefNarrative(req.user!.id, id, {
        narrative,
        model: input.model,
        promptVersion: input.promptVersion,
      });
      if (!brief) throw new AppError(404, 'Brief not found', 'not_found');

      const run: AiRun = AiRunSchema.parse({
        id: crypto.randomUUID(),
        briefId: brief.id,
        userId: req.user!.id,
        provider: input.provider ?? 'openrouter',
        model: input.model ?? brief.model ?? 'unknown',
        promptVersion: input.promptVersion ?? brief.promptVersion,
        status: input.status,
        inputTokens: input.usage?.inputTokens ?? null,
        outputTokens: input.usage?.outputTokens ?? null,
        costUsd: input.usage?.costUsd ?? null,
        latencyMs: input.usage?.latencyMs ?? null,
        error: input.error ?? null,
        createdAt: new Date().toISOString(),
      });
      await ctx.briefs.saveAiRun(run);

      res.json({ brief, aiRun: run });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
