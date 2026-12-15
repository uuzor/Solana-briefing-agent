import { Pool } from 'pg';
import { config } from '../config';
import { logger } from '../lib/logger';

export function createPool(connectionString: string = config.databaseUrl): Pool {
  const pool = new Pool({
    connectionString: connectionString.replace('sslmode=require', 'sslmode=verify-full'),
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', (err) => {
    logger.error('pg.pool_error', { error: err.message });
  });
  return pool;
}
