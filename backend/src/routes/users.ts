import { Router } from 'express';
import type { AppContext } from '../context';
import { requireUser } from '../lib/auth';
import { assertAddress, createUserSchema } from '../lib/validation';

export function usersRouter(ctx: AppContext): Router {
  const router = Router();

  // Registration returns the API key exactly once.
  router.post('/', async (req, res, next) => {
    try {
      const input = createUserSchema.parse(req.body ?? {});
      if (input.walletAddress) assertAddress('solana', input.walletAddress);
      const { user, apiKey } = await ctx.store.createUser({
        walletAddress: input.walletAddress,
        label: input.label,
      });
      res.status(201).json({
        userId: user.id,
        apiKey,
        walletAddress: user.walletAddress ?? null,
        label: user.label ?? null,
        createdAt: user.createdAt,
        warning: 'Store this API key now; it is shown only once.',
      });
    } catch (err) {
      next(err);
    }
  });

  const auth = requireUser(ctx.store);

  router.get('/me', auth, async (req, res, next) => {
    try {
      const user = await ctx.store.getUser(req.user!.id);
      if (!user) {
        res.status(404).json({ error: { code: 'not_found', message: 'User not found' } });
        return;
      }
      const [watchlist, alerts, devices] = await Promise.all([
        ctx.store.listWatchlist(user.id),
        ctx.store.listAlerts(user.id),
        ctx.store.listDevices(user.id),
      ]);
      res.json({
        user: {
          id: user.id,
          walletAddress: user.walletAddress ?? null,
          label: user.label ?? null,
          createdAt: user.createdAt,
          lastSeenAt: user.lastSeenAt,
        },
        counts: {
          watchlist: watchlist.length,
          alerts: alerts.length,
          devices: devices.length,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/rotate-key', auth, async (req, res, next) => {
    try {
      const apiKey = await ctx.store.rotateApiKey(req.user!.id);
      res.json({ apiKey, warning: 'Store this API key now; it is shown only once.' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
