# Spec — F06: Check-in e Painel do Evento

## Decisões Técnicas
- **Serviço `src/services/checkin.ts`**:
  - `performCheckIn(organizerId, eventId, rawCode)`: executa dentro de transação PostgreSQL com lock `SELECT * FROM events WHERE id = $1 FOR UPDATE`:
    1. Garante `event.organizer_id === organizerId` (**R13**).
    2. Busca ingresso por `UPPER(TRIM(code))` onde `event_id = $1` (com `FOR UPDATE` no ticket se existir).
    3. Avalia estritamente na ordem de **R10**:
       - Se ticket não encontrado para este `eventId` (não existe ou pertence a outro evento): retorna `{ ok: false, message: 'Ingresso inválido para este evento' }`.
       - Se `event.status === 'cancelled'`: retorna `{ ok: false, message: 'Evento cancelado' }`.
       - Se `ticket.status !== 'confirmed'`: retorna `{ ok: false, message: 'Ingresso não confirmado' }`.
       - Se `ticket.checked_in === true`: retorna `{ ok: false, message: 'Ingresso já utilizado' }`.
       - Caso contrário: executa `UPDATE tickets SET checked_in = TRUE, checked_in_at = NOW(), updated_at = NOW() WHERE id = $1` e retorna `{ ok: true, message: 'Entrada liberada' }`.
  - `getEventDashboard(eventId, eventCapacity, eventStatus)`: consulta agregada em `tickets` para o evento (somando vitrine + API):
    - `confirmedCount`: `COUNT(*) FILTER (WHERE status = 'confirmed')` (inclui `checked_in = true`)
    - `pendingCount`: `COUNT(*) FILTER (WHERE status = 'pending')`
    - `checkInsCount`: `COUNT(*) FILTER (WHERE status = 'confirmed' AND checked_in = TRUE)`
    - `refundedCount`: `COUNT(*) FILTER (WHERE status = 'refunded')`
    - `revenueCents`: `COALESCE(SUM(unit_price_cents) FILTER (WHERE status = 'confirmed'), 0)` (**R03, R12**)
    - `availableSeats`: `eventStatus === 'cancelled' ? 0 : Math.max(0, eventCapacity - (confirmedCount + pendingCount))` (**R05**)
- **Integração na página de gestão (`/organizer/events/:id`)**:
  - Exibe os 6 indicadores exatos do painel (`Confirmados`, `Pendentes`, `Check-ins`, `Vagas disponíveis`, `Receita` em `R$ X,XX`, `Estornados`).
  - Exibe formulário de check-in (`POST /organizer/events/:id/checkin`) com campo `code` e feedback da mensagem exata da regra R10.
