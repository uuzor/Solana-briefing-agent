import type { NextFunction, Request, Response } from 'express';
import type { Store } from '../store/store';

export function extractApiKey(req: Request): string | undefined {
  const auth = req.header('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return req.header('x-api-key') ?? undefined;
}

export function requireUser(store: Store) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const key = extractApiKey(req);
      if (!key) {
        res.status(401).json({
          error: {
            code: 'missing_api_key',
            message: 'Provide Authorization: Bearer <apiKey> or x-api-key',
          },
        });
        return;
      }

      const user = await store.findUserByApiKey(key);
      if (!user) {
        res.status(401).json({ error: { code: 'invalid_api_key', message: 'Invalid API key' } });
        return;
      }

      req.user = { id: user.id, walletAddress: user.walletAddress, label: user.label };
      if (Date.now() - Date.parse(user.lastSeenAt) > 60_000) {
        await store.touchUser(user.id);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
