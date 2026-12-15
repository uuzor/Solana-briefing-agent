import { Router } from 'express';
import type { AppContext } from '../context';
import { searchQuery } from '../lib/validation';
import { resolveCoinAddress, searchCoins } from '../services/search';

export function searchRouter(ctx: AppContext): Router {
  const router = Router();

  // Accepts q, query, or symbol. `symbol=SOL` ranks the exact ticker first.
  router.get('/', async (req, res, next) => {
    try {
      const query = searchQuery.parse(req.query);
      res.json(await searchCoins(ctx.cg, query));
    } catch (err) {
      next(err);
    }
  });

  router.get('/resolve', async (req, res, next) => {
    try {
      const symbol = String(req.query.symbol ?? req.query.q ?? '').trim();
      const coinId = req.query.coinId ? String(req.query.coinId) : undefined;
      res.json(
        await resolveCoinAddress(ctx.cg, {
          symbol: symbol || undefined,
          coinId,
          network: String(req.query.network ?? 'solana'),
        }),
      );
    } catch (err) {
      next(err);
    }
  });

  return router;
}
