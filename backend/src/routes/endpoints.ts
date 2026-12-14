import { Router } from 'express';
import { buildApiCatalog } from '../docs/apiCatalog';

export function endpointsRouter(): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const host = req.get('host') ?? 'localhost';
    const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const baseUrl = `${forwardedProto || req.protocol}://${host}`;
    res.json(buildApiCatalog(baseUrl));
  });

  return router;
}
