import { Router } from 'express';
import type { AppContext } from '../context';
import { AppError } from '../lib/errors';
import { parseEpochSeconds } from '../lib/time';
import { assertAddress, exitQuoteQuery, networkQuery, ohlcvQuery } from '../lib/validation';
import { getExitQuote } from '../services/exitQuote';
import { ensureOhlcv, TIMEFRAME_SECONDS } from '../services/history';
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

  // Closed candles are persisted and reused; only missing ranges (and the open tail) hit CoinGecko.
  router.get('/:address/ohlcv', async (req, res, next) => {
    try {
      const query = ohlcvQuery.parse(req.query);
      const address = req.params.address;
      assertAddress(query.network, address);

      const now = Math.floor(Date.now() / 1000);
      const to = parseEpochSeconds(query.to, now);
      const from = parseEpochSeconds(
        query.from,
        to - query.limit * TIMEFRAME_SECONDS[query.timeframe],
      );
      if (from >= to) {
        throw new AppError(400, 'from must be before to', 'invalid_range');
      }

      res.json(
        await ensureOhlcv(ctx.cg, ctx.history, query.network, address, query.timeframe, from, to),
      );
    } catch (err) {
      next(err);
    }
  });

  return router;
}
