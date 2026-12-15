import { Router } from 'express';
import type { AppContext } from '../context';
import { requireUser } from '../lib/auth';
import { AppError } from '../lib/errors';

export function realtimeRouter(ctx: AppContext): Router {
  const router = Router();
  router.use(requireUser(ctx.store));

  router.get('/wallet-snapshots', async (req, res, next) => {
    try {
      if (!ctx.realtime) {
        throw new AppError(503, 'Neon Realtime is not configured', 'realtime_unavailable');
      }
      const sealed = await ctx.realtime.sealWalletSnapshots(req.user!.id);
      res.json({ sealed, url: ctx.realtime.url, db: ctx.realtime.db });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
