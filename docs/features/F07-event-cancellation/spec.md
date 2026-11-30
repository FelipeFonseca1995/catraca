# Spec — F07: Cancelamento Irreversível de Eventos

## Decisões Técnicas
- **Serviço `cancelEvent(organizerId, eventId)` em `src/services/events.ts`**:
  - Executa dentro de transação PostgreSQL com `SELECT * FROM events WHERE id = $1 FOR UPDATE`:
    1. Verifica posse `event.organizer_id === organizerId` (**R13**).
    2. Se já `cancelled`, mantém idempotente ou retorna erro claro sem reverter.
    3. Atualiza `UPDATE events SET status = 'cancelled', updated_at = NOW() WHERE id = $1`.
    4. Atualiza atomicamente todos os ingressos ativos do evento em uma única query (<10ms, bem abaixo de 10s):
       ```sql
       UPDATE tickets
       SET status = CASE
             WHEN status = 'confirmed' THEN 'refunded'
             WHEN status = 'pending' THEN 'cancelled'
             ELSE status
           END,
           updated_at = NOW()
       WHERE event_id = $1 AND status IN ('confirmed', 'pending')
       ```
       (**R11**).
- **Rota `POST /organizer/events/:id/cancel`**:
  - Protegida por `requireOrganizer` e posse (`R13`).
  - Redireciona para `/organizer/events/:id`.
- **Efeitos transversais obrigatórios garantidos**:
  - **Edição/Publicação (`F02`)**: `GET /organizer/events/:id` desabilita/oculta formulário de edição e botão de publicar quando `status === 'cancelled'`, e `POST /edit` / `POST /publish` rejeitam com `409`/`400` (**R11**).
  - **Gateway tardio (`F03`)**: Quando um cartão `0003`/`0004` (30–40s) termina após o cancelamento, `applyGatewayResult` trava a linha e vê `ticket.status === 'cancelled'` e `event.status === 'cancelled'`, não fazendo nenhuma alteração (**R11**).
  - **Vitrine & Participante (`F04`)**: Evento `cancelled` some de `GET /` e `GET /events/:id` (`404`); em `/my-tickets`, ingressos aparecem como `cancelado` ou `estornado` (**R02, R11**).
  - **API de Parceiros (`F05`)**: Evento `cancelled` some de `GET /api/partner/events`, `POST .../purchases` retorna `404 {"error":"event_not_available"}`, e `GET /api/partner/tickets/:id` retorna `cancelled` ou `refunded` (**R02, R11**).
  - **Check-in e Painel (`F06`)**: No check-in de evento cancelado, a página exibe `Evento cancelado` (ou responde `Evento cancelado` para qualquer código existente no evento), e o painel exibe `Confirmados 0`, `Pendentes 0`, `Check-ins 0` (se nenhum confirmado restou — `checkInsCount` conta apenas `confirmed` com `checked_in = true`), `Vagas disponíveis 0`, `Receita R$ 0,00` e `Estornados N` (**R05, R10, R11, R12**).
  - Nota importante sobre `Check-ins` no painel após cancelamento (Passo 14): `Check-ins: ingressos confirmados que já passaram pelo check-in`. Como os ingressos confirmados viraram `refunded` (não são mais `confirmed`), `Check-ins` é `0`! Nossa query `COUNT(*) FILTER (WHERE status = 'confirmed' AND checked_in = TRUE)` garante isso exatamente!
