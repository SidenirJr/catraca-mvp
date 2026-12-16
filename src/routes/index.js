import { authRouter } from './auth.js';
import { cancelRouter } from './cancel.js';
import { checkinRouter } from './checkin.js';
import { organizerRouter } from './organizer.js';
import { partnerRouter } from './partner.js';
import { purchaseRouter } from './purchase.js';
import { storefrontRouter } from './storefront.js';

// Ponto único de montagem: cada feature acrescenta uma linha aqui.
export function registerRoutes(app, ctx) {
  app.locals.db = ctx.db; // usado por loadOwnedEvent e renderManagePage
  app.use(authRouter(ctx));
  app.use(storefrontRouter(ctx));
  app.use(organizerRouter(ctx));
  app.use(purchaseRouter(ctx));
  app.use(cancelRouter(ctx));
  app.use('/api/partner', partnerRouter(ctx));
  app.use(checkinRouter(ctx));
}
