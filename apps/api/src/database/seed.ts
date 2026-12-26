import { Pool } from 'pg';
import { getEnv } from '../config/env';

/**
 * Seeds demo data required for local development and demos.
 *
 * @param databaseUrl - PostgreSQL connection string; taken from the environment by default.
 * @returns Resolves when the seed run has finished.
 * @throws {Error} When the database is unreachable or a seed statement fails.
 * @remarks Stage 1 checks connectivity only; demo business, halls, schedules, pricing rules and promo codes arrive with stages 2–8. See {@link http://localhost:3002/docs/getting-started#database | Database}.
 */
export async function runSeed(databaseUrl?: string): Promise<number> {
  const connectionString = databaseUrl ?? getEnv().DATABASE_URL;
  const pool = new Pool({ connectionString });

  try {
    await pool.query('select 1');
    return 0;
  } finally {
    await pool.end();
  }
}
