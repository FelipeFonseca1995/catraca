# Spec — F03: Motor de Reserva Atômica e Gateway Simulado

## Decisões Técnicas
- **Reserva Atômica (`src/services/tickets.ts`)**:
  - Valida formato do cartão (`/^\d{16}$/`) **antes** de abrir transação ou criar ingresso (**Gateway**).
  - Dentro de transação PostgreSQL (`BEGIN`):
    1. Executa `SELECT id, status, capacity, price_cents FROM events WHERE id = $1 FOR UPDATE`. Esse lock pessimista serializa todas as compras, edições de lotação e cancelamentos daquele evento.
    2. Se não encontrado ou `status !== 'published'`, faz `ROLLBACK` e retorna erro tipado `EVENT_NOT_AVAILABLE`.
    3. Conta `SELECT COUNT(*)::int AS occupied FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')`.
    4. Se `occupied >= event.capacity`, faz `ROLLBACK` e retorna erro tipado `SOLD_OUT` (**R05, R07**).
    5. Gera `ticketId` (`tkt_<random>`) e `code` único de 8 caracteres alfanuméricos maiúsculos sem ambiguidade (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) com retry em colisão (**R09**).
    6. Grava `tickets` com `status = 'pending'`, `unit_price_cents = event.price_cents`, `card_last4 = cardNumber.slice(-4)` (**R03, R06**).
    7. Faz `COMMIT` e dispara `scheduleGatewayDecision(ticketId, cardLast4)` de forma assíncrona, retornando imediatamente o ticket `pending` (**R06**).
- **Disponibilidade (`getEventAvailability`)**:
  - Se `event.status === 'cancelled'`, `availableSeats = 0`; caso contrário `Math.max(0, event.capacity - occupied)` onde `occupied = count(pending + confirmed)` (**R05**).
- **Gateway Simulado (`src/services/gateway.ts`)**:
  - Regra de decisão e atraso (multiplicado por `config.gatewayDelayScale`, que é `1` no ambiente padrão):
    - `0001`: `confirmed`, delay aleatório `2000..5000ms`
    - `0002`: `declined`, delay aleatório `2000..5000ms`
    - `0003`: `confirmed`, delay aleatório `30000..40000ms`
    - `0004`: `declined`, delay aleatório `30000..40000ms`
    - Qualquer outro final: `declined`, delay aleatório `2000..5000ms`
  - Ao vencer o timer, `applyGatewayResult(ticketId, nextStatus)` abre transação, faz `SELECT t.status AS ticket_status, e.status AS event_status FROM tickets t JOIN events e ON e.id = t.event_id WHERE t.id = $1 FOR UPDATE OF t, e`, e só atualiza `tickets.status = nextStatus` se `ticket_status === 'pending' && event_status !== 'cancelled'` (**R08, R11**).
- **Pool DB**: `max: 40` conexões no `pg.Pool` para suportar tranquilamente rajadas de 30+ requisições simultâneas sem timeout de pool.
