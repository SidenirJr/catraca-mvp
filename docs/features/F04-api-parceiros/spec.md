# Spec — F04 API de parceiros

Critérios: F04-A1…A7, X-03, X-04. Wave 3 (paralela a F05 e F06). Regras: R02, R05, R06, R07. Contrato HTTP **fixo** do brief.

## Decisões técnicas
- `src/routes/partner.js`, montado em `/api/partner` (uma linha em `routes/index.js`). Tudo JSON.
- **Autenticação** (`X-Api-Key` vs `config.partnerApiKey`, `crypto.timingSafeEqual` sobre hashes): primeiro middleware do router; falha → 401 `{"error":"unauthorized"}`, antes de qualquer validação, inclusive para rotas inexistentes sob `/api/partner`.
- `GET /events` → `listPublishedEvents(db)` (F02) mapeado para `{id,name,startsAt: toIsoBr(starts_at), priceCents: price_cents, availableSeats: availableSeats(db,event)}`.
- `POST /events/:eventId/purchases` → `purchaseTicket(db,{eventId, buyerEmail, cardNumber, userId:null, channel:'partner'})` (F03). Mapeamento: `invalid_request` → 422; `event_not_available` → 404; `sold_out` → 409; ok → 202 `{ticketId, code, status:'pending'}`. Corpo ausente/JSON malformado/não objeto → 422 `invalid_request` (handler de erro do `express.json` dentro do router, **depois** da chave).
- `GET /tickets/:ticketId` → `getTicket` (F03): `{ticketId, code, eventId, status, checkedIn: Boolean(checked_in)}`; inexistente → 404 `{"error":"ticket_not_found"}`. Qualquer canal (storefront ou partner).
- Compra de parceiro não grava `user_id`.
- Sem novas tabelas nem alteração do esquema.

## Interfaces consumidas
F02 `listPublishedEvents`; F03 `purchaseTicket` (ordem de erros já implementada lá), `getTicket`; F01 `seats`, `time`, config (`partnerApiKey`), helpers de teste.
