import { Router } from 'express';
import type { AppContext } from '../context';
import { config } from '../config';
import { requireUser } from '../lib/auth';
import { widgetQuery } from '../lib/validation';
import { biggestMove, refreshWallet, type BiggestMove } from '../services/wallets';
import type { TrackedWallet, WalletSnapshot } from '../store/types';

export function widgetRouter(ctx: AppContext): Router {
  const router = Router();
  router.use(requireUser(ctx.store));

  // The widget reads only this response: total value, 24h change, biggest move.
  router.get('/', async (req, res, next) => {
    try {
      const query = widgetQuery.parse(req.query);
      if (query.deviceToken && !(await ctx.store.findDevice(req.user!.id, query.deviceToken))) {
        res.status(404).json({ error: { code: 'not_found', message: 'Device not found' } });
        return;
      }

      const wallets = query.deviceToken
        ? await ctx.store.listWalletsForDevice(req.user!.id, query.deviceToken)
        : await ctx.store.listWallets(req.user!.id);

      const entries: Array<{ wallet: TrackedWallet; snapshot: WalletSnapshot }> = [];
      for (const wallet of wallets) {
        let snapshot = await ctx.store.getWalletSnapshot(wallet.id);
        const stale = !snapshot || Date.now() - Date.parse(snapshot.at) > config.widgetMaxStaleMs;
        if (stale) {
          try {
            snapshot = await refreshWallet(ctx.cg, wallet);
            await ctx.store.setWalletSnapshot(snapshot);
            await ctx.store.markWalletRefreshed(wallet.id);
          } catch {
            // Keep the previous snapshot if a refresh fails.
          }
        }
        if (snapshot) entries.push({ wallet, snapshot });
      }

      const totalValueUsd = entries.reduce((sum, entry) => sum + entry.snapshot.totalValueUsd, 0);
      const change24hUsd = entries.reduce((sum, entry) => sum + entry.snapshot.change24hUsd, 0);
      const previousTotal = totalValueUsd - change24hUsd;
      const change24hPct = previousTotal > 0 ? (change24hUsd / previousTotal) * 100 : 0;

      let overall: (BiggestMove & { walletAddress: string }) | null = null;
      for (const entry of entries) {
        const move = biggestMove(entry.snapshot.tokens);
        if (move && (!overall || Math.abs(move.change24hUsd) > Math.abs(overall.change24hUsd))) {
          overall = { ...move, walletAddress: entry.wallet.address };
        }
      }

      res.json({
        totalValueUsd,
        change24hUsd,
        change24hPct,
        biggestMove: overall,
        wallets: entries.map((entry) => ({
          address: entry.wallet.address,
          label: entry.wallet.label ?? null,
          totalValueUsd: entry.snapshot.totalValueUsd,
          change24hUsd: entry.snapshot.change24hUsd,
          change24hPct: entry.snapshot.change24hPct,
          biggestMove: biggestMove(entry.snapshot.tokens),
          lastUpdatedAt: entry.snapshot.at,
        })),
        walletCount: entries.length,
        asOf: new Date().toISOString(),
        attribution: 'Data by CoinGecko API',
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
