import { runMigrations } from './migrate';

runMigrations()
  .then(() => {
    console.log('Migrations applied successfully');
  })
  .catch((error: unknown) => {
    console.error('Migration failed', error);
    process.exitCode = 1;
  });
