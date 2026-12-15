import { Router } from 'express';
import type { AppContext } from '../context';

export function healthRouter(ctx: AppContext): Router {
  const router = Router();
  router.get('/', async (_req, res, next) => {
    try {
      res.json({
        ok: true,
        uptimeSec: Math.round(process.uptime()),
        cache: ctx.cg.cacheStats,
        store: ctx.storeKind,
        counts: await ctx.store.stats(),
        history: await ctx.history.stats(),
        realtime: ctx.realtime ? 'enabled' : 'disabled',
        coingeckoKeyConfigured: true,
        push: ctx.pushMode,
      });
    } catch (err) {
      next(err);
    }
  });
  return router;
}
