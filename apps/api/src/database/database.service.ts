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
    this.pool = new Pool({ connectionString: getEnv().DATABASE_URL });
    this.db = drizzle(this.pool, { schema });
  }

  /**
   * Checks that PostgreSQL accepts queries through the shared pool.
   *
   * @returns `true` when `SELECT 1` succeeds, `false` otherwise.
   * @remarks See {@link http://localhost:3002/docs/getting-started#health-check | Health check}.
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
   * @remarks See {@link http://localhost:3002/docs/getting-started#health-check | Health check}.
   */
  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
