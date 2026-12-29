import { createApp } from './app.js';
import { getConfig } from './config.js';
import { closePool } from './db.js';

const cfg = getConfig();
const app = createApp();

const server = app.listen(cfg.port, () => {
  console.log(`ReWear Connect API listening on port ${cfg.port} (${cfg.nodeEnv})`);
});

async function shutdown() {
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
