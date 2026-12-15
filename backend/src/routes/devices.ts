import { Router } from 'express';
import type { AppContext } from '../context';
import { requireUser } from '../lib/auth';
import { maskToken } from '../lib/logger';
import { createDeviceSchema } from '../lib/validation';

export function devicesRouter(ctx: AppContext): Router {
  const router = Router();
  router.use(requireUser(ctx.store));

  router.post('/', async (req, res, next) => {
    try {
      const input = createDeviceSchema.parse(req.body);
      const owner = await ctx.store.findDeviceOwner(input.token);
      if (owner && owner !== req.user!.id) {
        res
          .status(409)
          .json({ error: { code: 'device_in_use', message: 'deviceToken belongs to another user' } });
        return;
      }
      const device = await ctx.store.upsertDevice(req.user!.id, input.token, input.platform);
      res.status(201).json({
        ok: true,
        device: {
          token: device.token,
          platform: device.platform ?? null,
          createdAt: device.createdAt,
          lastSeenAt: device.lastSeenAt,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const devices = await ctx.store.listDevices(req.user!.id);
      res.json({
        count: devices.length,
        devices: devices.map((device) => ({
          token: maskToken(device.token),
          platform: device.platform ?? null,
          createdAt: device.createdAt,
          lastSeenAt: device.lastSeenAt,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:token', async (req, res, next) => {
    try {
      const removed = await ctx.store.removeDevice(req.user!.id, req.params.token);
      if (!removed) {
        res.status(404).json({ error: { code: 'not_found', message: 'Device not found' } });
        return;
      }
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
