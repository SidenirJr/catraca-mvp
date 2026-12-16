import { authRouter } from './auth.js';
import { organizerRouter } from './organizer.js';
import { storefrontRouter } from './storefront.js';

// Ponto único de montagem: cada feature acrescenta uma linha aqui.
export function registerRoutes(app, ctx) {
  app.locals.db = ctx.db; // usado por loadOwnedEvent e renderManagePage
  app.use(authRouter(ctx));
  app.use(storefrontRouter(ctx));
  app.use(organizerRouter(ctx));
}
