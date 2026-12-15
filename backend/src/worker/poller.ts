import type { AppContext } from '../context';
import { config } from '../config';
import { logger } from '../lib/logger';
import { buildSnapshot, evaluateAlert } from '../services/alerts';
import { recordMonitorRun } from '../services/agent/monitor';
import type { Alert } from '../store/types';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function startPoller(ctx: AppContext): () => void {
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runOnce(ctx);
    } catch (err) {
      logger.error('poller.tick_failed', { error: err instanceof Error ? err.message : String(err) });
    } finally {
      running = false;
    }
  };

  const timer = setInterval(tick, config.pollIntervalMs);
  timer.unref();
  void tick();
  logger.info('poller.started', { intervalMs: config.pollIntervalMs });

  return () => {
    clearInterval(timer);
    logger.info('poller.stopped');
  };
}

async function runOnce(ctx: AppContext): Promise<void> {
  const alerts = (await ctx.store.listAllAlerts()).filter((a) => a.enabled);
  if (alerts.length === 0) {
    logger.debug('poller.no_alerts');
    return;
  }

  // Snapshots are shared across users, so fetch each token once per tick.
  const groups = new Map<string, Alert[]>();
  for (const alert of alerts) {
    const key = `${alert.network}:${alert.address}`;
    const existing = groups.get(key);
    if (existing) existing.push(alert);
    else groups.set(key, [alert]);
  }

  for (const [key, list] of groups) {
    const { network, address } = list[0];
    try {
      const current = await buildSnapshot(ctx.cg, network, address);
      const previous = await ctx.store.getSnapshot(network, address);

      for (const alert of list) {
        const result = evaluateAlert(alert, previous, current, alert.symbol);
        if (!result.triggered) continue;

        const last = alert.lastTriggeredAt ? Date.parse(alert.lastTriggeredAt) : 0;
        if (Date.now() - last < config.alertCooldownMs) {
          logger.debug('alert.cooldown', { id: alert.id });
          continue;
        }

        let runId: string | undefined;
        try {
          const run = await recordMonitorRun(ctx, alert, current, result);
          runId = run.id;
        } catch (err) {
          logger.warn('monitor.proposal_failed', { id: alert.id, error: err instanceof Error ? err.message : String(err) });
        }

        const sent = await ctx.fcm.send({
          token: alert.deviceToken,
          title: result.title ?? 'Alert',
          body: result.body ?? '',
          data: { alertId: alert.id, address, network, type: alert.type, runId: runId ?? '' },
        });

        if (sent.ok) {
          await ctx.store.markTriggered(alert.id);
          logger.info('alert.sent', { id: alert.id, type: alert.type, dryRun: sent.dryRun });
        } else {
          logger.warn('alert.send_failed', { id: alert.id, error: sent.error });
        }
      }

      await ctx.store.setSnapshot(current);
    } catch (err) {
      logger.warn('poller.token_failed', {
        key,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    await sleep(300);
  }
}
