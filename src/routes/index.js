import { requireRole } from '../auth.js';
import { esc, layout, send } from '../lib/views.js';
import { authRouter } from './auth.js';
import { purchaseRouter } from './purchase.js';

// Ponto único de montagem: cada feature acrescenta uma linha aqui.
export function registerRoutes(app, ctx) {
  app.use(authRouter(ctx));
  app.use(purchaseRouter(ctx));

  // Stub da F01 para provar requireRole (R13 base); a F02 o substitui.
  app.get('/organizer', requireRole('organizer'), (req, res) =>
    send(res, 200, layout({ user: req.user, title: 'Área do organizador', body: `<h1>Área do organizador</h1><p>Olá, ${esc(req.user.name)}.</p>` })));
}
