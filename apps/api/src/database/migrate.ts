import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { getEnv } from '../config/env';

/**
 * Applies pending Drizzle SQL migrations located in `apps/api/drizzle`.
 *
 * @param databaseUrl - PostgreSQL connection string; taken from the environment by default.
 * @returns Resolves when all pending migrations have been applied.
 * @throws {Error} When the database is unreachable or a migration fails.
 * @remarks Run through `pnpm db:migrate` or before API start in Docker Compose. See {@link http://localhost:3002/docs/getting-started#database | Database}.
 */
export async function runMigrations(databaseUrl?: string): Promise<void> {
  const connectionString = databaseUrl ?? getEnv().DATABASE_URL;
  const migrationsFolder = path.join(__dirname, '..', '..', 'drizzle');
  const pool = new Pool({ connectionString });

  try {
    const database = drizzle(pool);
    await migrate(database, { migrationsFolder });
  } finally {
    await pool.end();
  }
}
