import express from 'express';
import { loadUser } from './auth.js';
import { notFound } from './lib/views.js';
import { registerRoutes } from './routes/index.js';

export function createApp(ctx) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.urlencoded({ extended: false }));
  app.use(loadUser(ctx.db));
  app.get('/healthz', (req, res) => res.type('text').send('ok'));
  registerRoutes(app, ctx);
  app.use((req, res) => notFound(req, res));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    console.error(err);
    res.status(err.status || 500).type('text').send(err.status ? 'Requisição inválida' : 'Erro interno');
  });
  return app;
}
