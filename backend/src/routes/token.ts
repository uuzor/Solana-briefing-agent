import { Router } from 'express';
import type { AppContext } from '../context';
import { assertAddress, exitQuoteQuery, networkQuery } from '../lib/validation';
import { getExitQuote } from '../services/exitQuote';
import { getSecurity } from '../services/security';

export function tokenRouter(ctx: AppContext): Router {
  const router = Router();

  router.get('/:address/security', async (req, res, next) => {
    try {
      const { network } = networkQuery.parse(req.query);
      const address = req.params.address;
      assertAddress(network, address);
      res.json(await getSecurity(ctx.cg, network, address));
    } catch (err) {
      next(err);
    }
  });

  router.get('/:address/exit-quote', async (req, res, next) => {
    try {
      const query = exitQuoteQuery.parse(req.query);
      const address = req.params.address;
      assertAddress(query.network, address);
      res.json(
        await getExitQuote(ctx.cg, query.network, address, {
          amount: query.amount,
          amountUsd: query.amountUsd,
        }),
      );
    } catch (err) {
      next(err);
    }
  });

  return router;
}
