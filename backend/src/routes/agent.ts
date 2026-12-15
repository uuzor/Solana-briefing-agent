import { Router } from 'express';
import { z } from 'zod';
import { StartAgentRunSchema } from '@tail-brief/shared';
import type { AppContext } from '../context';
import { requireUser } from '../lib/auth';
import { AppError } from '../lib/errors';
import { runAgent } from '../services/agent/runtime';

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export function agentRouter(ctx: AppContext): Router {
  const router = Router();
  router.use(requireUser(ctx.store));

  router.post('/runs', async (req, res, next) => {
    try {
      const input = StartAgentRunSchema.parse(req.body ?? {});
      const run = await runAgent(ctx, req.user!.id, input);
      res.status(201).json(run);
    } catch (err) {
      next(err);
    }
  });

  router.get('/runs', async (req, res, next) => {
    try {
      const { limit } = listQuery.parse(req.query);
      res.json({ items: await ctx.analytics.listAgentRuns(req.user!.id, limit) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/runs/:id', async (req, res, next) => {
    try {
      const run = await ctx.analytics.getAgentRun(req.user!.id, req.params.id);
      if (!run) throw new AppError(404, 'Agent run not found', 'not_found');
      res.json(run);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
