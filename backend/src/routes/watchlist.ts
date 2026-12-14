import { Router } from 'express';
import type { AppContext } from '../context';
import { requireUser } from '../lib/auth';
import { AppError } from '../lib/errors';
import {
  assertAddress,
  createWatchlistSchema,
  listWatchlistQuery,
  updateWatchlistSchema,
} from '../lib/validation';
import { enrichWatchlist } from '../services/watchlist';

export function watchlistRouter(ctx: AppContext): Router {
  const router = Router();
  router.use(requireUser(ctx.store));

  router.get('/', async (req, res, next) => {
    try {
      const query = listWatchlistQuery.parse(req.query);
      res.json({ items: await enrichWatchlist(ctx.store, ctx.cg, req.user!.id, query.enrich) });
    } catch (err) {
      next(err);
    }
  });

  // One call to watch a token and optionally create its alerts.
  router.post('/', async (req, res, next) => {
    try {
      const input = createWatchlistSchema.parse(req.body);
      assertAddress(input.network, input.address);

      const rules = input.alerts ?? [];
      let deviceToken = input.deviceToken;
      if (rules.length > 0) {
        if (!deviceToken) {
          const primary = ctx.store.getPrimaryDevice(req.user!.id);
          if (!primary) {
            throw new AppError(
              400,
              'No device registered; add deviceToken or call POST /devices',
              'no_device',
            );
          }
          deviceToken = primary.token;
        } else {
          const owner = ctx.store.findDeviceOwner(deviceToken);
          if (owner && owner !== req.user!.id) {
            throw new AppError(409, 'deviceToken belongs to another user', 'device_in_use');
          }
          if (!owner) ctx.store.upsertDevice(req.user!.id, deviceToken, 'unknown');
        }
      }

      let { symbol, name } = input;
      if (!symbol || !name) {
        try {
          const info = await ctx.cg.tokenInfo(input.network, input.address);
          symbol = symbol ?? info.symbol;
          name = name ?? info.name;
        } catch {
          // Metadata is best-effort; the item is still added.
        }
      }

      const item = ctx.store.addWatchlistItem(req.user!.id, {
        network: input.network,
        address: input.address,
        symbol,
        name,
        note: input.note,
      });

      const alerts = [];
      if (deviceToken) {
        for (const rule of rules) {
          alerts.push(
            ctx.store.createAlert(req.user!.id, {
              network: input.network,
              address: input.address,
              type: rule.type,
              threshold: rule.threshold,
              deviceToken,
              symbol: rule.symbol ?? symbol,
              name: rule.name ?? name,
            }),
          );
        }
      }

      res.status(201).json({ item, alerts });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', (req, res, next) => {
    try {
      const patch = updateWatchlistSchema.parse(req.body);
      const item = ctx.store.updateWatchlistItem(req.user!.id, req.params.id, patch);
      if (!item) throw new AppError(404, 'Watchlist item not found', 'not_found');
      res.json(item);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', (req, res) => {
    const removed = ctx.store.removeWatchlistItem(req.user!.id, req.params.id);
    if (!removed) {
      res.status(404).json({ error: { code: 'not_found', message: 'Watchlist item not found' } });
      return;
    }
    res.status(204).send();
  });

  return router;
}
