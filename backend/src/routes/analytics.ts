import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  CrossWindowRequestSchema,
  SESSION_PRESETS,
  StrategyRuleSchema,
  WindowComparisonRequestSchema,
  type CrossWindowRequest,
  type StrategyRule,
  type WindowComparisonRequest,
} from '@tail-brief/shared';
import type { AppContext } from '../context';
import { requireUser } from '../lib/auth';
import { AppError } from '../lib/errors';
import { compareWindows } from '../services/analytics/comparison';
import { crossWindow } from '../services/analytics/cross';
import { runCached } from '../services/analytics/service';
import { runStrategy } from '../services/analytics/strategy';

const SaveAnalysisBodySchema = z.object({
  name: z.string().min(1).max(80),
  kind: z.enum(['window_compare', 'cross', 'strategy']),
  request: z.record(z.unknown()),
  resultId: z.string().max(128).nullable().optional(),
  walletId: z.string().uuid().nullable().optional(),
  visibility: z.enum(['private', 'public']).optional(),
});

const SaveStrategyBodySchema = z.object({
  name: z.string().min(1).max(80),
  rule: StrategyRuleSchema,
  walletId: z.string().uuid().nullable().optional(),
  visibility: z.enum(['private', 'public']).optional(),
});

const idSchema = z.string().uuid();

function compareCompute(ctx: AppContext, request: WindowComparisonRequest) {
  return (cache: Parameters<typeof compareWindows>[2]) => compareWindows(ctx, request, cache);
}

function crossCompute(ctx: AppContext, request: CrossWindowRequest) {
  return (cache: Parameters<typeof crossWindow>[2]) => crossWindow(ctx, request, cache);
}

function strategyCompute(ctx: AppContext, rule: StrategyRule) {
  return (cache: Parameters<typeof runStrategy>[2]) => runStrategy(ctx, rule, cache);
}

export function analyticsRouter(ctx: AppContext): Router {
  const router = Router();

  router.get('/share/:slug', async (req, res, next) => {
    try {
      const analysis = await ctx.analytics.getPublicAnalysis(req.params.slug);
      if (analysis) {
        const cached = analysis.resultId ? await ctx.analytics.getCached(analysis.resultId) : undefined;
        res.json({
          analysis: {
            name: analysis.name,
            kind: analysis.kind,
            createdAt: analysis.createdAt,
            shareSlug: analysis.shareSlug,
          },
          result: cached?.result ?? null,
          cache: cached ? { state: 'hit', cachedAt: cached.createdAt, key: cached.cacheKey } : null,
        });
        return;
      }
      const strategy = await ctx.analytics.getPublicStrategy(req.params.slug);
      if (!strategy) throw new AppError(404, 'Shared result not found', 'not_found');
      const cached = strategy.lastResultId ? await ctx.analytics.getCached(strategy.lastResultId) : undefined;
      res.json({
        strategy: {
          name: strategy.name,
          rule: strategy.rule,
          createdAt: strategy.createdAt,
          shareSlug: strategy.shareSlug,
        },
        result: cached?.result ?? null,
        cache: cached ? { state: 'hit', cachedAt: cached.createdAt, key: cached.cacheKey } : null,
      });
    } catch (err) {
      next(err);
    }
  });

  router.use(requireUser(ctx.store));

  router.post('/windows/compare', async (req, res, next) => {
    try {
      const request = WindowComparisonRequestSchema.parse(req.body ?? {});
      const run = await runCached(
        ctx,
        req.user!.id,
        'window_compare',
        request,
        compareCompute(ctx, request),
      );
      res.setHeader('X-Cache', run.cache.state);
      res.json(run.result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/windows/cross', async (req, res, next) => {
    try {
      const request = CrossWindowRequestSchema.parse(req.body ?? {});
      const run = await runCached(ctx, req.user!.id, 'cross', request, crossCompute(ctx, request));
      res.setHeader('X-Cache', run.cache.state);
      res.json(run.result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/strategies/test', async (req, res, next) => {
    try {
      const rule = StrategyRuleSchema.parse(req.body ?? {});
      const run = await runCached(ctx, req.user!.id, 'strategy', rule, strategyCompute(ctx, rule));
      res.setHeader('X-Cache', run.cache.state);
      res.json(run.result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/presets', (_req, res) => {
    res.json({ items: SESSION_PRESETS });
  });

  router.get('/runs/:id', async (req, res, next) => {
    try {
      const cached = await ctx.analytics.getCached(req.params.id);
      if (!cached) throw new AppError(404, 'Analysis run not found', 'not_found');
      res.json({ result: cached.result, cache: { state: 'hit', cachedAt: cached.createdAt, key: cached.cacheKey } });
    } catch (err) {
      next(err);
    }
  });

  router.get('/analyses', async (req, res, next) => {
    try {
      res.json({ items: await ctx.analytics.listAnalyses(req.user!.id) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/analyses', async (req, res, next) => {
    try {
      const input = SaveAnalysisBodySchema.parse(req.body ?? {});
      res.status(201).json(await ctx.analytics.saveAnalysis(req.user!.id, input));
    } catch (err) {
      next(err);
    }
  });

  router.patch('/analyses/:id', async (req, res, next) => {
    try {
      const id = idSchema.parse(req.params.id);
      const input = SaveAnalysisBodySchema.parse(req.body ?? {});
      const row = await ctx.analytics.replaceAnalysis(req.user!.id, id, input);
      if (!row) throw new AppError(404, 'Saved analysis not found', 'not_found');
      res.json(row);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/analyses/:id', async (req, res, next) => {
    try {
      const id = idSchema.parse(req.params.id);
      const deleted = await ctx.analytics.deleteAnalysis(req.user!.id, id);
      if (!deleted) throw new AppError(404, 'Saved analysis not found', 'not_found');
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.get('/strategies', async (req, res, next) => {
    try {
      res.json({ items: await ctx.analytics.listStrategies(req.user!.id) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/strategies', async (req, res, next) => {
    try {
      const input = SaveStrategyBodySchema.parse(req.body ?? {});
      res.status(201).json(await ctx.analytics.saveStrategy(req.user!.id, input));
    } catch (err) {
      next(err);
    }
  });

  router.patch('/strategies/:id', async (req, res, next) => {
    try {
      const id = idSchema.parse(req.params.id);
      const input = SaveStrategyBodySchema.parse(req.body ?? {});
      const row = await ctx.analytics.replaceStrategy(req.user!.id, id, input);
      if (!row) throw new AppError(404, 'Saved strategy not found', 'not_found');
      res.json(row);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/strategies/:id', async (req, res, next) => {
    try {
      const id = idSchema.parse(req.params.id);
      const deleted = await ctx.analytics.deleteStrategy(req.user!.id, id);
      if (!deleted) throw new AppError(404, 'Saved strategy not found', 'not_found');
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.post('/strategies/:id/run', async (req, res, next) => {
    try {
      const id = idSchema.parse(req.params.id);
      const saved = await ctx.analytics.getStrategy(req.user!.id, id);
      if (!saved) throw new AppError(404, 'Saved strategy not found', 'not_found');
      const rule = StrategyRuleSchema.parse(saved.rule);
      const run = await runCached(ctx, req.user!.id, 'strategy', rule, strategyCompute(ctx, rule));
      const updated = await ctx.analytics.markStrategyRun(
        req.user!.id,
        id,
        run.resultId,
        new Date().toISOString(),
      );
      res.setHeader('X-Cache', run.cache.state);
      res.json({ strategy: updated, result: run.result });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
