import { loadConfig } from './config';
import { runMigrations } from './db/migrate';
import { runSeed } from './db/seed';
import { createApp } from './app';

async function main() {
  const config = loadConfig();
  await runMigrations();
  await runSeed();

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`Catraca listening on port ${config.port}`);
  });
}

main().catch((err) => {
  console.error('Failed to start Catraca:', err);
  process.exit(1);
});
