import { Router } from 'express';
import type { AppContext } from '../context';

export function healthRouter(ctx: AppContext): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    res.json({
      ok: true,
      uptimeSec: Math.round(process.uptime()),
      cache: ctx.cg.cacheStats,
      counts: ctx.store.stats(),
      coingeckoKeyConfigured: true,
      push: ctx.pushMode,
    });
  });
  return router;
}
