import express from 'express';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const databasePath = process.env.DATABASE_PATH ?? fileURLToPath(new URL('../data/notes.sqlite', import.meta.url));
const { app, close } = createApp(databasePath);
const port = Number(process.env.PORT ?? 3000);

if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite');
  const vite = await createServer({ configLoader: 'runner', server: { middlewareMode: true } });
  app.use(vite.middlewares);
} else {
  app.use(express.static(fileURLToPath(new URL('../dist', import.meta.url))));
}

const server = app.listen(port, '0.0.0.0', () => console.log(`Margins listening on port ${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => {
    close();
    process.exit(0);
  }));
}
