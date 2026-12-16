import { Router } from 'express';
import { requireRole } from '../auth.js';
import { renderManagePage } from '../manage/page.js';
import { loadOwnedEvent } from '../manage/owned.js';
import '../manage/index.js';
import { cancelEvent } from '../services/cancel.js';

const MSG = {
  already_cancelled: 'O evento já foi cancelado.',
  not_published: 'Só é possível cancelar um evento publicado.',
  not_found: 'Evento não encontrado.',
};

export function cancelRouter({ db }) {
  const r = Router();
  r.post('/organizer/events/:id/cancel', requireRole('organizer'), loadOwnedEvent, (req, res) => {
    const result = cancelEvent(db, req.user.id, req.event.id);
    if (result.ok) return res.redirect(`/organizer/events/${req.event.id}`);
    renderManagePage(req, res, { status: 409, errors: { form: MSG[result.code] } });
  });
  return r;
}
