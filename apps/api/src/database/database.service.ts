import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '../config/env';
import * as schema from './schema';

/**
 * Owns the PostgreSQL connection pool and the Drizzle client shared by API modules.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#database | Database} and {@link http://localhost:3002/docs/architecture/overview | Architecture overview}.
 */
@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  readonly pool: Pool;
  readonly db: NodePgDatabase<typeof schema>;

  constructor() {
    const apiEnv = getEnv();
    this.pool = new Pool({
      connectionString: apiEnv.DATABASE_URL,
      connectionTimeoutMillis: apiEnv.DATABASE_CONNECTION_TIMEOUT_MS,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
    this.pool.on('error', (poolError) => {
      this.logger.error('Idle PostgreSQL client error', poolError.stack);
    });
    this.db = drizzle(this.pool, { schema });
  }

  /**
   * Checks that PostgreSQL accepts queries through the shared pool.
   *
   * @returns `true` when `SELECT 1` succeeds, `false` otherwise (including connection timeout).
   * @remarks The pool uses `DATABASE_CONNECTION_TIMEOUT_MS` (5 s by default), so `/api/health` returns `503` quickly
   * when PostgreSQL is unreachable. See {@link http://localhost:3002/docs/getting-started#health-check | Health check}
   * and {@link http://localhost:3002/docs/architecture/reliability#health | Health and degraded modes}.
   */
  async ping(): Promise<boolean> {
    try {
      await this.pool.query('select 1');
      return true;
    } catch (error) {
      const details = error instanceof Error ? error.stack : String(error);
      this.logger.error('Database ping failed', details);
      return false;
    }
  }

  /**
   * Closes the connection pool when the Nest application shuts down.
   *
   * @remarks Called by Nest graceful shutdown (`app.enableShutdownHooks()`), waiting for checked-out clients.
   * See {@link http://localhost:3002/docs/architecture/reliability#shutdown | Graceful shutdown}.
   */
  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
