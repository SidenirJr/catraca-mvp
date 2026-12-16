import { Router } from 'express';
import { requireRole } from '../auth.js';
import { renderManagePage } from '../manage/page.js';
import { loadOwnedEvent } from '../manage/owned.js';
import '../manage/index.js';
import { checkIn } from '../services/checkin.js';

export function checkinRouter({ db }) {
  const r = Router();
  r.post('/organizer/events/:id/checkin', requireRole('organizer'), loadOwnedEvent, (req, res) => {
    const result = checkIn(db, { eventId: req.event.id, code: req.body?.code });
    renderManagePage(req, res, { flash: { checkin: result } });
  });
  return r;
}
