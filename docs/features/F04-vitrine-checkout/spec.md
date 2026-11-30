# Spec — F04: Vitrine Pública e Checkout do Participante

## Decisões Técnicas
- **Rotas Web (`src/routes/vitrine.ts`)**:
  - `GET /`: Vitrine pública (acessível sem login). Lista eventos retornados por `listPublishedEvents()` com cálculo de `availableSeats` via `getEventAvailability(eventId)` (**R02, R05**). Quando `availableSeats <= 0`, exibe `Ingressos esgotados` no lugar do formulário de compra (**R07**).
  - `GET /events/:id`: Página de detalhe do evento publicado e não cancelado (caso `draft` ou `cancelled` ou inexistente, retorna `404` sem expor na vitrine). Exibe formulário de compra (campo `cardNumber`, 16 dígitos) para participante autenticado, ou link para `/login` para visitante, ou `Ingressos esgotados` se `availableSeats <= 0` (**R07**).
  - `POST /events/:id/buy`: Protegida por `requireParticipant`. Valida `cardNumber` (16 dígitos); chama `reserveTicket({ eventId, userId, buyerEmail, channel: 'vitrine', cardNumber })` (**R06**).
    - Se `SOLD_OUT`, renderiza `Ingressos esgotados` (status HTTP `409`).
    - Se sucesso, redireciona (`303`) imediatamente para `/my-tickets` sem esperar o gateway (**R06**).
  - `GET /my-tickets`: Protegida por `requireParticipant`. Lista todos os ingressos onde `user_id = req.user.id`, exibindo nome/data/local do evento, código único (`code`) e rótulo em português do status: `pending` -> `pendente`, `confirmed` -> `confirmado`, `declined` -> `recusado`, `cancelled` -> `cancelado`, `refunded` -> `estornado` (**R09**).
