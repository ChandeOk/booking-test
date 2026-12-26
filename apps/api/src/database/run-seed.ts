import { runSeed } from './seed';

runSeed()
  .then((seedResult) => {
    console.log(`Seed finished: ${JSON.stringify(seedResult)}`);
  })
  .catch((error: unknown) => {
    console.error('Seed failed', error);
    process.exitCode = 1;
  });
