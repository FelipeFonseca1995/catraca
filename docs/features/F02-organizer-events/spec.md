# Spec — F02: Gestão de Eventos do Organizador

## Decisões Técnicas
- **Serviço `src/services/events.ts`**:
  - `createEvent(organizerId, input)`: valida `name` não vazio, `location` não vazio, `capacity` inteiro `>= 1`, `priceCents` inteiro `> 0`, `startsAt` parseado em `America/Sao_Paulo` estritamente maior que `new Date()` (**R01**). Cria com `status = 'draft'` (**R02**).
  - `updateEvent(organizerId, eventId, input)`: executa dentro de transação com `SELECT * FROM events WHERE id = $1 FOR UPDATE`. Verifica `event.organizer_id === organizerId` (**R13**), rejeita se `event.status === 'cancelled'` (**R11**), valida `startsAt > now` (**R01**), `priceCents > 0`, `capacity >= 1` e calcula `occupiedSeats = COUNT(*) FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')`; se `input.capacity < occupiedSeats`, rejeita (**R03, R05**). Atualização de `price_cents` muda apenas a tabela `events`, preservando `tickets.unit_price_cents` já gravados (**R03**).
  - `publishEvent(organizerId, eventId)`: verifica posse (**R13**) e `status === 'draft'`, alterando para `'published'` (**R02**).
  - `listOrganizerEvents(organizerId)` e `getOrganizerEventById(organizerId, eventId)`: filtram/validam `organizer_id === organizerId`; caso contrário retornam `null` / HTTP `403` ou `404` sem renderizar nenhum dado do evento (**R13**).
  - `listPublishedEvents()`: retorna eventos com `status = 'published'` ordenados por `starts_at ASC` (**R02**).
- **Rotas `src/routes/organizer.ts`**:
  - Protegidas por `requireOrganizer`.
  - `GET /organizer`: lista apenas eventos do organizador logado.
  - `GET /organizer/events/new` e `POST /organizer/events`: formulário e criação.
  - `GET /organizer/events/:id`: página de gestão com endereço próprio (**R04**) contendo formulário de edição, botão Publicar (quando `draft`), espaço/gancho para painel e check-in (F06) e cancelamento (F07).
  - `POST /organizer/events/:id/edit` e `POST /organizer/events/:id/publish`.
