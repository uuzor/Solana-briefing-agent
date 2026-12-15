import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { config } from './config';
import type { AppContext } from './context';
import { AppError } from './lib/errors';
import { logger } from './lib/logger';
import { agentRouter } from './routes/agent';
import { alertsRouter } from './routes/alerts';
import { analyticsRouter } from './routes/analytics';
import { billingRouter } from './routes/billing';
import { briefsRouter } from './routes/briefs';
import { devicesRouter } from './routes/devices';
import { endpointsRouter } from './routes/endpoints';
import { healthRouter } from './routes/health';
import { realtimeRouter } from './routes/realtime';
import { searchRouter } from './routes/search';
import { tokenRouter } from './routes/token';
import { usersRouter } from './routes/users';
import { walletsRouter } from './routes/wallets';
import { watchlistRouter } from './routes/watchlist';
import { widgetRouter } from './routes/widget';

function isZodError(err: unknown): err is ZodError {
  return (
    err instanceof ZodError ||
    (typeof err === 'object' &&
      err !== null &&
      (err as { name?: unknown }).name === 'ZodError' &&
      Array.isArray((err as { issues?: unknown }).issues))
  );
}

export function createApp(ctx: AppContext) {
  const app = express();
  app.set('trust proxy', 1);

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin === '*' ? true : config.corsOrigin }));
  app.use(express.json({ limit: '256kb' }));
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: config.rateLimitPerMin,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    }),
  );

  app.use('/health', healthRouter(ctx));
  app.use('/search', searchRouter(ctx));
  app.use('/token', tokenRouter(ctx));
  app.use('/briefs', briefsRouter(ctx));
  app.use('/analytics', analyticsRouter(ctx));
  app.use('/agent', agentRouter(ctx));
  app.use('/billing', billingRouter(ctx));
  app.use('/users', usersRouter(ctx));
  app.use('/watchlist', watchlistRouter(ctx));
  app.use('/wallets', walletsRouter(ctx));
  app.use('/widget', widgetRouter(ctx));
  app.use('/alerts', alertsRouter(ctx));
  app.use('/devices', devicesRouter(ctx));
  app.use('/realtime', realtimeRouter(ctx));
  app.use('/endpoints', endpointsRouter());

  // The web dashboard lives in a separate Vercel project. Keep browser routes working
  // from the API domain too, while the JSON API stays under its own prefixes.
  app.get('/', (_req, res) => res.redirect(config.webAppUrl));
  app.get(['/dashboard', '/dashboard/*', '/share', '/share/*'], (req, res) => {
    res.redirect(`${config.webAppUrl}${req.originalUrl}`);
  });

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'Not found' } });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (isZodError(err)) {
      res.status(400).json({
        error: { code: 'validation_error', message: 'Invalid request', details: err.issues },
      });
      return;
    }
    if (err instanceof AppError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message } });
      return;
    }
    logger.error('unhandled_error', { error: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: { code: 'internal_error', message: 'Internal server error' } });
  });

  return app;
}
