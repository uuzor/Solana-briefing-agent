import { Router } from 'express';
import type { AppContext } from '../context';
import { requireUser } from '../lib/auth';
import { AppError } from '../lib/errors';
import {
  assertAddress,
  createWalletSchema,
  listWalletsQuery,
  updateWalletSchema,
} from '../lib/validation';
import { refreshWallet, walletSummary } from '../services/wallets';

export function walletsRouter(ctx: AppContext): Router {
  const router = Router();
  router.use(requireUser(ctx.store));

  // Add a wallet and fetch its first snapshot immediately.
  router.post('/', async (req, res, next) => {
    try {
      const input = createWalletSchema.parse(req.body);
      assertAddress(input.network, input.address);

      if (input.deviceToken) {
        const owner = ctx.store.findDeviceOwner(input.deviceToken);
        if (owner && owner !== req.user!.id) {
          throw new AppError(409, 'deviceToken belongs to another user', 'device_in_use');
        }
        if (!owner) ctx.store.upsertDevice(req.user!.id, input.deviceToken, 'unknown');
      }

      const wallet = ctx.store.addWallet(req.user!.id, {
        network: input.network,
        address: input.address,
        label: input.label,
        deviceToken: input.deviceToken,
      });

      const snapshot = await refreshWallet(ctx.cg, wallet);
      ctx.store.setWalletSnapshot(snapshot);
      ctx.store.markWalletRefreshed(wallet.id);

      res.status(201).json({
        wallet: {
          id: wallet.id,
          address: wallet.address,
          network: wallet.network,
          label: wallet.label ?? null,
          deviceToken: wallet.deviceToken ?? null,
          createdAt: wallet.createdAt,
        },
        summary: walletSummary(wallet, snapshot),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/', (req, res, next) => {
    try {
      const query = listWalletsQuery.parse(req.query);
      const wallets = query.deviceToken
        ? ctx.store.listWalletsForDevice(req.user!.id, query.deviceToken)
        : ctx.store.listWallets(req.user!.id);
      res.json({
        wallets: wallets.map((wallet) => walletSummary(wallet, ctx.store.getWalletSnapshot(wallet.id))),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', (req, res, next) => {
    try {
      const wallet = ctx.store.getWallet(req.user!.id, req.params.id);
      if (!wallet) throw new AppError(404, 'Wallet not found', 'not_found');
      res.json({ wallet, snapshot: ctx.store.getWalletSnapshot(wallet.id) ?? null });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', (req, res, next) => {
    try {
      const patch = updateWalletSchema.parse(req.body);
      if (patch.deviceToken) {
        const owner = ctx.store.findDeviceOwner(patch.deviceToken);
        if (owner && owner !== req.user!.id) {
          throw new AppError(409, 'deviceToken belongs to another user', 'device_in_use');
        }
        if (!owner) ctx.store.upsertDevice(req.user!.id, patch.deviceToken, 'unknown');
      }
      const wallet = ctx.store.updateWallet(req.user!.id, req.params.id, patch);
      if (!wallet) throw new AppError(404, 'Wallet not found', 'not_found');
      res.json(wallet);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', (req, res) => {
    const removed = ctx.store.removeWallet(req.user!.id, req.params.id);
    if (!removed) {
      res.status(404).json({ error: { code: 'not_found', message: 'Wallet not found' } });
      return;
    }
    res.status(204).send();
  });

  router.post('/:id/refresh', async (req, res, next) => {
    try {
      const wallet = ctx.store.getWallet(req.user!.id, req.params.id);
      if (!wallet) throw new AppError(404, 'Wallet not found', 'not_found');
      const snapshot = await refreshWallet(ctx.cg, wallet);
      ctx.store.setWalletSnapshot(snapshot);
      ctx.store.markWalletRefreshed(wallet.id);
      res.json({ summary: walletSummary(wallet, snapshot), snapshot });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
