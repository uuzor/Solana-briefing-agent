import type { AppContext } from '../context';
import { config } from '../config';
import { logger } from '../lib/logger';
import { biggestMove, detectWalletActivity, refreshWallet } from '../services/wallets';
import type { TrackedWallet, WalletSnapshot } from '../store/types';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function startWalletWorker(ctx: AppContext): () => void {
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await refreshAllWallets(ctx);
      await maybeDailySummaries(ctx);
    } catch (err) {
      logger.error('walletWorker.tick_failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      running = false;
    }
  };

  const timer = setInterval(tick, config.walletRefreshIntervalMs);
  timer.unref();
  void tick();
  logger.info('walletWorker.started', { intervalMs: config.walletRefreshIntervalMs });

  return () => {
    clearInterval(timer);
    logger.info('walletWorker.stopped');
  };
}

function cooldownOk(wallet: TrackedWallet): boolean {
  const last = wallet.lastActivityAlertAt ? Date.parse(wallet.lastActivityAlertAt) : 0;
  return Date.now() - last >= config.walletActivityCooldownMs;
}

async function refreshAllWallets(ctx: AppContext): Promise<void> {
  const wallets = await ctx.store.listAllWallets();
  if (wallets.length === 0) {
    logger.debug('walletWorker.no_wallets');
    return;
  }

  for (const wallet of wallets) {
    try {
      const current = await refreshWallet(ctx.cg, wallet);
      const previous = await ctx.store.getWalletSnapshot(wallet.id);
      const events = detectWalletActivity(previous, current, {
        largeTradeUsd: config.walletLargeTradeUsd,
        concentrationPct: config.walletConcentrationPct,
      });

      if (events.length > 0 && cooldownOk(wallet)) {
        const deviceToken =
          wallet.deviceToken ?? (await ctx.store.getPrimaryDevice(wallet.userId))?.token;
        if (deviceToken) {
          const short = wallet.label || `${wallet.address.slice(0, 4)}…${wallet.address.slice(-4)}`;
          const sent = await ctx.fcm.send({
            token: deviceToken,
            title: `Wallet ${short} activity`,
            body: events.map((event) => `• ${event.title} — ${event.detail}`).join('\n'),
            data: { walletId: wallet.id, address: wallet.address, network: wallet.network },
          });
          if (sent.ok) {
            await ctx.store.markWalletActivityAlert(wallet.id);
            logger.info('wallet.activity_sent', {
              walletId: wallet.id,
              events: events.length,
              dryRun: sent.dryRun,
            });
          } else {
            logger.warn('wallet.activity_send_failed', { walletId: wallet.id, error: sent.error });
          }
        }
      }

      await ctx.store.setWalletSnapshot(current);
      await ctx.store.markWalletRefreshed(wallet.id);
    } catch (err) {
      logger.warn('walletWorker.refresh_failed', {
        walletId: wallet.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    await sleep(300);
  }
}

async function maybeDailySummaries(ctx: AppContext): Promise<void> {
  const now = Date.now();

  for (const user of await ctx.store.listUsers()) {
    const wallets = await ctx.store.listWallets(user.id);
    if (wallets.length === 0) continue;

    const last = user.lastDailySummaryAt ? Date.parse(user.lastDailySummaryAt) : 0;
    const due =
      config.dailySummaryIntervalMs < 24 * 60 * 60_000
        ? !last || now - last >= config.dailySummaryIntervalMs
        : new Date().getUTCHours() >= config.dailySummaryHourUtc &&
          (!last || now - last >= 24 * 60 * 60_000);
    if (!due) continue;

    const device = await ctx.store.getPrimaryDevice(user.id);
    if (!device) continue;

    const entries = (
      await Promise.all(
        wallets.map(async (wallet) => ({
          wallet,
          snapshot: await ctx.store.getWalletSnapshot(wallet.id),
        })),
      )
    ).filter((entry): entry is { wallet: TrackedWallet; snapshot: WalletSnapshot } =>
      Boolean(entry.snapshot),
    );
    if (entries.length === 0) continue;

    const total = entries.reduce((sum, entry) => sum + entry.snapshot.totalValueUsd, 0);
    const changeUsd = entries.reduce((sum, entry) => sum + entry.snapshot.change24hUsd, 0);
    const previousTotal = total - changeUsd;
    const changePct = previousTotal > 0 ? (changeUsd / previousTotal) * 100 : 0;

    const lines = [
      `Total $${Math.round(total).toLocaleString()} (${changePct >= 0 ? '+' : ''}${changePct.toFixed(1)}%)`,
    ];
    for (const { wallet, snapshot } of entries.slice(0, 3)) {
      const move = biggestMove(snapshot.tokens);
      const short = wallet.label || `${wallet.address.slice(0, 4)}…${wallet.address.slice(-4)}`;
      lines.push(
        `• ${short} $${Math.round(snapshot.totalValueUsd).toLocaleString()} (${
          snapshot.change24hPct >= 0 ? '+' : ''
        }${snapshot.change24hPct.toFixed(1)}%)${
          move
            ? ` · ${move.symbol} ${move.change24hPct >= 0 ? '+' : ''}${move.change24hPct.toFixed(1)}%`
            : ''
        }`,
      );
    }
    if (entries.length > 3) lines.push(`+${entries.length - 3} more wallets`);

    const sent = await ctx.fcm.send({
      token: device.token,
      title: 'Daily wallet summary',
      body: lines.join('\n'),
      data: { kind: 'daily_summary' },
    });
    if (sent.ok) {
      await ctx.store.markDailySummary(user.id);
      logger.info('wallet.daily_summary_sent', {
        userId: user.id,
        wallets: entries.length,
        dryRun: sent.dryRun,
      });
    } else {
      logger.warn('wallet.daily_summary_failed', { userId: user.id, error: sent.error });
    }
  }
}
