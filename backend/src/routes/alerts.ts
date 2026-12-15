import { Router } from 'express';
import type { AppContext } from '../context';
import { requireUser } from '../lib/auth';
import { AppError } from '../lib/errors';
import { assertAddress, createAlertSchema, listAlertsQuery } from '../lib/validation';

export function alertsRouter(ctx: AppContext): Router {
  const router = Router();
  router.use(requireUser(ctx.store));

  router.post('/', async (req, res, next) => {
    try {
      const input = createAlertSchema.parse(req.body);
      assertAddress(input.network, input.address);

      // Seamless device resolution: use the user's latest device if none is given,
      // and auto-register a new token instead of forcing a separate call.
      let deviceToken = input.deviceToken;
      if (!deviceToken) {
        const primary = await ctx.store.getPrimaryDevice(req.user!.id);
        if (!primary) {
          throw new AppError(
            400,
            'No device registered; call POST /devices or include deviceToken',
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
      if (!deviceToken) {
        throw new AppError(400, 'No device registered', 'no_device');
      }

      // Fill symbol/name from CoinGecko so the client does not have to.
      let { symbol, name } = input;
      if (!symbol || !name) {
        try {
          const info = await ctx.cg.tokenInfo(input.network, input.address);
          symbol = symbol ?? info.symbol;
          name = name ?? info.name;
        } catch {
          // Best-effort; the alert is still valid without metadata.
        }
      }

      const alert = await ctx.store.createAlert(req.user!.id, {
        network: input.network,
        address: input.address,
        type: input.type,
        threshold: input.threshold,
        deviceToken,
        symbol,
        name,
      });

      // Alerting implies watching: keep the user's watchlist in sync.
      if (input.addToWatchlist) {
        await ctx.store.addWatchlistItem(req.user!.id, {
          network: input.network,
          address: input.address,
          symbol,
          name,
        });
      }

      res.status(201).json(alert);
    } catch (err) {
      next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const query = listAlertsQuery.parse(req.query);
      res.json({ alerts: await ctx.store.listAlerts(req.user!.id, query) });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const deleted = await ctx.store.deleteAlert(req.user!.id, req.params.id);
      if (!deleted) {
        res.status(404).json({ error: { code: 'not_found', message: 'Alert not found' } });
        return;
      }
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
