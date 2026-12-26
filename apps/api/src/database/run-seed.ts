import { runSeed } from './seed';

runSeed()
  .then((insertedRecords) => {
    console.log(`Seed finished: ${insertedRecords} records inserted`);
  })
  .catch((error: unknown) => {
    console.error('Seed failed', error);
    process.exitCode = 1;
  });
