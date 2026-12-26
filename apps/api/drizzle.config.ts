import { defineConfig } from 'drizzle-kit';

const defaultLocalDatabaseUrl = 'postgresql://booking:booking@localhost:5432/booking';

/**
 * Drizzle Kit configuration for generating and inspecting SQL migrations.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#database | Database}.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema/index.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? defaultLocalDatabaseUrl,
  },
});
