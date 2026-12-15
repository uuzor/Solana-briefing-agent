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
import { resolveCoinAddress } from '../services/search';
import type { Alert } from '../store/types';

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

      let address = input.address;
      let { symbol, name } = input;
      if (!address) {
        const resolved = await resolveCoinAddress(ctx.cg, {
          coinId: input.coinId,
          symbol: input.symbol,
          network: input.network,
        });
        address = resolved.address;
        symbol = resolved.symbol;
        name = resolved.name;
      }
      assertAddress(input.network, address);

      const rules = input.alerts ?? [];
      let deviceToken = input.deviceToken;
      if (rules.length > 0) {
        if (!deviceToken) {
          const primary = await ctx.store.getPrimaryDevice(req.user!.id);
          if (!primary) {
            throw new AppError(
              400,
              'No device registered; add deviceToken or call POST /devices',
              'no_device',
            );
          }
          deviceToken = primary.token;
        } else {
          const owner = await ctx.store.findDeviceOwner(deviceToken);
          if (owner && owner !== req.user!.id) {
            throw new AppError(409, 'deviceToken belongs to another user', 'device_in_use');
          }
          if (!owner) await ctx.store.upsertDevice(req.user!.id, deviceToken, 'unknown');
        }
      }

      if (!symbol || !name) {
        try {
          const info = await ctx.cg.tokenInfo(input.network, address);
          symbol = symbol ?? info.symbol;
          name = name ?? info.name;
        } catch {
          // Metadata is best-effort; the item is still added.
        }
      }

      const item = await ctx.store.addWatchlistItem(req.user!.id, {
        network: input.network,
        address,
        symbol,
        name,
        note: input.note,
      });

      const alerts: Alert[] = [];
      if (deviceToken) {
        for (const rule of rules) {
          alerts.push(
            await ctx.store.createAlert(req.user!.id, {
              network: input.network,
              address,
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

  router.patch('/:id', async (req, res, next) => {
    try {
      const patch = updateWatchlistSchema.parse(req.body);
      const item = await ctx.store.updateWatchlistItem(req.user!.id, req.params.id, patch);
      if (!item) throw new AppError(404, 'Watchlist item not found', 'not_found');
      res.json(item);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const removed = await ctx.store.removeWatchlistItem(req.user!.id, req.params.id);
      if (!removed) {
        res.status(404).json({ error: { code: 'not_found', message: 'Watchlist item not found' } });
        return;
      }
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
