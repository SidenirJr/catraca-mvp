import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { startBackground } from './background.js';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { seedDb } from './seed.js';

export async function startServer(config = loadConfig(), { seed = true } = {}) {
  const db = openDb(config.dbPath);
  if (seed) seedDb(db);
  const ctx = { db, config };
  const stopBackground = startBackground(ctx);
  const server = createApp(ctx).listen(config.port);
  await new Promise((resolve) => server.once('listening', resolve));
  const close = async () => {
    stopBackground();
    await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
    db.close();
  };
  return { ...ctx, server, port: server.address().port, close };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = await startServer();
  console.log(`Catraca no ar em http://localhost:${app.port}`);
  const shutdown = () => app.close().then(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
