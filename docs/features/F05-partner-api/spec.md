# Spec — F05: API de Parceiros

## Decisões Técnicas
- **Router `src/routes/partner.ts`** montado em `/api/partner` com `requirePartnerApiKey` (`F01`).
- **`GET /api/partner/events`**:
  - Busca eventos `status = 'published'` e calcula `availableSeats` (vagas = `capacity - (pending + confirmed)`).
  - Formata cada item exatamente como:
    `{ id, name, startsAt, priceCents, availableSeats }` onde `startsAt` é string ISO-8601 com offset `-03:00` (ou ISO UTC válido).
- **`POST /api/partner/events/:eventId/purchases`**:
  - Ordem estrita de validação após `X-Api-Key`:
    1. **422 `{"error":"invalid_request"}`**: `buyerEmail` ausente ou inválido (regex e-mail válido), ou `cardNumber` ausente ou diferente de `/^\d{16}$/`.
    2. **404 `{"error":"event_not_available"}`**: evento inexistente, `draft` ou `cancelled`.
    3. **409 `{"error":"sold_out"}`**: sem vagas disponíveis no momento da transação `FOR UPDATE`.
  - Sucesso: HTTP `202` com `{"ticketId": ticket.id, "code": ticket.code, "status": "pending"}` sem `user_id` vinculado (`channel = 'partner'`).
- **`GET /api/partner/tickets/:ticketId`**:
  - Busca ingresso de qualquer canal (`vitrine` ou `partner`) por `id`.
  - Se não encontrado: `404` `{"error":"ticket_not_found"}`.
  - Se encontrado: `200` `{"ticketId": t.id, "code": t.code, "eventId": t.eventId, "status": t.status, "checkedIn": t.checkedIn}`.
