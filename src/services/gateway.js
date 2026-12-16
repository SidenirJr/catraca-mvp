const FAST = [2000, 4500]; // brief: 2–5 s (teto menor, com folga)
const SLOW = [30000, 39000]; // brief: 30–40 s

// Gateway simulado: o resultado e o atraso dependem do final do cartão.
export function gatewayPlan(cardNumber, scale = 1) {
  const last4 = String(cardNumber).slice(-4);
  const outcome = last4 === '0001' || last4 === '0003' ? 'approved' : 'declined';
  const [min, max] = last4 === '0003' || last4 === '0004' ? SLOW : FAST;
  return { outcome, delayMs: Math.round((min + Math.random() * (max - min)) * scale) };
}

// Guarda de R11: só mexe em 'pending'; resposta tardia não altera cancelled/refunded.
// 'declined' deixa de contar em occupiedSeats, o que libera a vaga (R08).
export function resolveDueTickets(db, now = Date.now()) {
  return Number(db.prepare(`UPDATE tickets SET status = CASE gateway_outcome WHEN 'approved' THEN 'confirmed' ELSE 'declined' END
    WHERE status = 'pending' AND gateway_due_at <= ?`).run(now).changes);
}

// O estado vive no banco: reiniciar o processo não perde pendentes (F03-A12).
export function startGatewayWorker({ db }, { intervalMs = 250 } = {}) {
  const timer = setInterval(() => {
    try { resolveDueTickets(db); } catch (err) { console.error('gateway worker:', err.message); }
  }, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
