import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { config } from './config';
import type { AppContext } from './context';
import { AppError } from './lib/errors';
import { logger } from './lib/logger';
import { alertsRouter } from './routes/alerts';
import { devicesRouter } from './routes/devices';
import { endpointsRouter } from './routes/endpoints';
import { healthRouter } from './routes/health';
import { tokenRouter } from './routes/token';
import { usersRouter } from './routes/users';
import { walletsRouter } from './routes/wallets';
import { watchlistRouter } from './routes/watchlist';
import { widgetRouter } from './routes/widget';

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
  app.use('/token', tokenRouter(ctx));
  app.use('/users', usersRouter(ctx));
  app.use('/watchlist', watchlistRouter(ctx));
  app.use('/wallets', walletsRouter(ctx));
  app.use('/widget', widgetRouter(ctx));
  app.use('/alerts', alertsRouter(ctx));
  app.use('/devices', devicesRouter(ctx));
  app.use('/endpoints', endpointsRouter());
  app.get('/', (_req, res) => res.redirect('/endpoints'));

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'Not found' } });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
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
