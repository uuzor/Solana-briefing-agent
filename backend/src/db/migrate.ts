import { createPool } from '../store/pg';
import { config } from '../config';
import { logger } from '../lib/logger';
import { SCHEMA_SQL } from './schema';

export async function migrate(
  connectionString: string = config.databaseUrlUnpooled || config.databaseUrl,
): Promise<void> {
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set; cannot run the Neon migration');
  }
  const pool = createPool(connectionString);
  try {
    await pool.query(SCHEMA_SQL);
    logger.info('db.migrated');
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error('db.migrate_failed', { error: err instanceof Error ? err.message : String(err) });
      process.exit(1);
    });
}
