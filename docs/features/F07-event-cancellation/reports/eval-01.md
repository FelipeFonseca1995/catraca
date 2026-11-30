# Relatório de Avaliação Independente — F07 (`F07-event-cancellation`)

- **Feature**: `F07-event-cancellation` — Cancelamento Irreversível de Eventos
- **Data**: `2026-11-30`
- **Branch / Commit avaliado**: `feat/F07-event-cancellation` (`5ef39d51c3dcb5ff8e6cb509dc0ffb42ea450124`)
- **Ferramenta e modelo**: `Antigravity Subagent (Evaluator) / Gemini 4 Hydrogen`
- **Contrato de referência**: [contract.md](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca/docs/features/F07-event-cancellation/contract.md)
- **Veredito geral**: **APROVADO**

---

## Veredito por Item

| Item | Descrição | Veredito |
|------|-----------|----------|
| `IT-F07-01` | Cancelamento irreversível e bloqueio de edição/republicação (R11, R13) | **APROVADO** |
| `IT-F07-02` | Conversão em <10s e imunidade a resposta tardia do gateway (R11) | **APROVADO** |
| `IT-F07-03` | Efeitos integrados em Vitrine, API de Parceiros, Check-in e Painel (R02, R05, R10, R11, R12) | **APROVADO** |

---

## 1. Gates Automatizados (`npm run gates`)

- **Comando executado**:
  ```powershell
  Set-Location "c:\Users\Felipe Fonseca\Documents\01. primeiro_projeto\Projetos Full Cycle\Nova pasta\catraca"; npm run gates
  ```
- **Resultado**: Código de saída `0` (`26` testes executados, `26` aprovados, `0` falhas, `0` ignorados).
- **Saída literal observada (resumo final TAP e subtestes relevantes)**:
  ```text
  > catraca@1.0.0 gates
  > node scripts/gates.mjs

   app  Built
   Network catraca_default  Creating
   Network catraca_default  Created
   Container catraca-db-1  Creating
   Container catraca-db-1  Created
   Container catraca-db-1  Starting
   Container catraca-db-1  Started
   Container catraca-db-1  Waiting
   Container catraca-db-1  Healthy
  CREATE DATABASE
  TAP version 13
  ok 1 - health endpoint returns ok
  ok 2 - seed accounts exist and can login; participant cannot access /organizer
  ok 3 - partner API key middleware rejects missing or wrong key with 401 unauthorized
  ok 4 - unit: parsePriceToCents accepts valid BRL formats and rejects <= 0 or invalid
  ok 5 - unit: parseStartsAt and formatStartsAtForInput handle America/Sao_Paulo and R01 future check
  ok 6 - IT-F02-01 & IT-F02-02: create draft event, reject past date, manage URL, and explicit publish
  ok 7 - IT-F02-03: capacity reduction below occupied seats is rejected; increase & price change preserve existing ticket prices (R03, R05)
  ok 8 - IT-F02-04: strict organizer isolation (Org B, participant, visitor) without data leak (R13)
  ok 9 - IT-F03-01: rejects invalid card numbers before inserting ticket and reserves pending immediately
  ok 10 - IT-F03-02: real concurrency enforces capacity 5 across 2 rounds of 30 parallel reserveTicket calls
  ok 11 - IT-F03-03: resolveGatewayBehavior delay windows (scale=1) and async gateway status + seat release
  ok 12 - IT-F03-04: preserves unit_price_cents after price change and guards against cancelled events / non-pending status
  ok 13 - unit: ticketStatusLabel maps all ticket statuses to Portuguese labels
  ok 14 - IT-F04-01: vitrine shows only published and non-cancelled events
  ok 15 - IT-F04-02: participant registers, buys via vitrine, sees pendente -> confirmado with code in /my-tickets
  ok 16 - IT-F04-03: sold out event displays Ingressos esgotados, returns 409, and releases seat after decline
  ok 17 - IT-F04-04: price update in organizer reflects on vitrine and next purchase while preserving prior ticket price
  ok 18 - IT-F05-01: rejects missing or invalid X-Api-Key with 401 unauthorized on all 3 routes
  ok 19 - IT-F05-02: GET /api/partner/events lists only published non-cancelled events with exact contract fields
  ok 20 - IT-F05-03: strict error ordering 422 -> 404 -> 409 -> 202 and ticket lookup across channels
  ok 21 - IT-F05-04(a): card ending in 0004 occupies seat while pending and frees seat when declined
  ok 22 - IT-F05-04(b): 2 rounds of 30 concurrent HTTP POST bursts on capacity-5 events produce exactly 5x 202 and 25x 409
  ok 23 - IT-F06-01: check-in evaluates R10 rules in strict priority order
  ok 24 - IT-F06-02: dashboard consolidates vitrine + API, multi-price revenue (R$ 350,00), check-ins and refunded counts
  ok 25 - IT-F06-03: blocks capacity reduction below occupied seats and enforces strict R13 isolation on panel & check-in
  # Subtest: IT-F07-01, IT-F07-02 & IT-F07-03: irreversible cancellation, <10s refund/cancel, late gateway immunity, vitrine/API/check-in/panel
  ok 26 - IT-F07-01, IT-F07-02 & IT-F07-03: irreversible cancellation, <10s refund/cancel, late gateway immunity, vitrine/API/check-in/panel
    ---
    duration_ms: 1149.384545
    type: 'test'
    ...
  1..26
  # tests 26
  # suites 0
  # pass 26
  # fail 0
  # cancelled 0
  # skipped 0
  # todo 0
  # duration_ms 11181.518638
   Container catraca-db-1  Stopping
   Container catraca-db-1  Stopped
   Container catraca-db-1  Removing
   Container catraca-db-1  Removed
   Network catraca_default  Removing
   Network catraca_default  Removed
  ```

---

## 2. Verificações Reais HTTP (`npm run up` → `http://localhost:3000`, `GATEWAY_DELAY_SCALE=1`)

Ambiente iniciado via `npm run up` (código `0`):
```text
 Container catraca-db-1  Healthy
 Container catraca-app-1  Healthy
Catraca is up at http://localhost:3000
```

### `IT-F07-01` — Cancelamento irreversível e bloqueio de edição/republicação (R11, R13)
- **Veredito**: **APROVADO**
- **Evidência de código**:
  - [events.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca/src/services/events.ts#L381-L433): `cancelEvent` adquire `FOR UPDATE` no evento, rejeita com `403 FORBIDDEN` se `existing.organizer_id !== organizerId`, rejeita com `409 EVENT_CANCELLED` se já cancelado, atualiza `status = 'cancelled'` e converte ingressos `confirmed -> refunded` e `pending -> cancelled` na mesma transação.
  - [events.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca/src/services/events.ts#L301-L363): `updateEvent` e `publishEvent` rejeitam eventos `cancelled` com `409 EVENT_CANCELLED`.
  - [organizer.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca/src/routes/organizer.ts#L89-L168): quando `event.status === 'cancelled'`, omite formulários de edição, publicação e cancelamento e exibe o aviso `"Este evento foi cancelado e não pode mais ser editado ou publicado."`.
- **Saída literal observada em HTTP real**:
  ```text
  Health: 200 {"status":"ok"}
  E3 created and published: id=evt_93b7a735cefd9387 name="E3 Eval F07 1796056898151"
  IT-F07-01 OrgB POST /cancel: status=403 containsEventName=false
  E3 in /api/partner/events after OrgB attempt: true availableSeats=5
  IT-F07-01 OrgA POST /cancel: status=303 location=/organizer/events/evt_93b7a735cefd9387 durationMs=5
  IT-F07-01 UI flags: statusCancelado=true hasEditForm=false hasPublishForm=false hasCancelForm=false hasCancelledWarning=true
  IT-F07-01 POST /edit on cancelled: status=409 hasMsg=true
  IT-F07-01 POST /publish on cancelled: status=409 hasMsg=true
  IT-F07-01 POST /cancel again on cancelled: status=409
  ```

### `IT-F07-02` — Conversão em <10s e imunidade a resposta tardia do gateway (R11)
- **Veredito**: **APROVADO**
- **Evidência de código**:
  - [events.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca/src/services/events.ts#L419-L429): conversão atômica e imediata dentro de `cancelEvent` (`confirmed -> refunded`, `pending -> cancelled`).
  - [gateway.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca/src/services/gateway.ts#L75-L109): `applyGatewayResult` realiza `FOR UPDATE OF t, e` e só aplica `nextStatus` quando `row.ticket_status === 'pending' && row.event_status !== 'cancelled'`.
- **Saída literal observada em HTTP real (`GATEWAY_DELAY_SCALE=1`, janelas reais 2–5s e 30–40s)**:
  ```text
  T5 purchase (0003): status=202 body={"ticketId":"tkt_5d16939f7a19570d","code":"28LSQ8T3","status":"pending"}
  T6 purchase (0001): status=202 body={"ticketId":"tkt_d283c337a3fae8f2","code":"WSG2YQZ4","status":"pending"}
  T6 confirmed in 5136ms: status=confirmed
  T5 before cancel at 5140ms: status=pending
  IT-F07-01 OrgA POST /cancel: status=303 location=/organizer/events/evt_93b7a735cefd9387 durationMs=5
  IT-F07-02 check at +8ms after cancel: T5={"ticketId":"tkt_5d16939f7a19570d","code":"28LSQ8T3","eventId":"evt_93b7a735cefd9387","status":"cancelled","checkedIn":false}, T6={"ticketId":"tkt_d283c337a3fae8f2","code":"WSG2YQZ4","eventId":"evt_93b7a735cefd9387","status":"refunded","checkedIn":false}
  Waiting 35615ms to reach >45s from T5 purchase...
  IT-F07-02 check at +46002ms after T5 purchase: T5={"ticketId":"tkt_5d16939f7a19570d","code":"28LSQ8T3","eventId":"evt_93b7a735cefd9387","status":"cancelled","checkedIn":false}, T6={"ticketId":"tkt_d283c337a3fae8f2","code":"WSG2YQZ4","eventId":"evt_93b7a735cefd9387","status":"refunded","checkedIn":false}
  ```

### `IT-F07-03` — Efeitos integrados em Vitrine, API de Parceiros, Check-in e Painel (R02, R05, R10, R11, R12)
- **Veredito**: **APROVADO**
- **Evidência de código**:
  - Vitrine e API: [vitrine.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca/src/routes/vitrine.ts#L28-L41) mapeia `cancelled -> cancelado` e `refunded -> estornado`; [partner.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca/src/routes/partner.ts#L18-L82) lista apenas `published` via `listPublishedEvents()` e retorna `404 {"error":"event_not_available"}` para compra em evento não publicado/cancelado.
  - Check-in e Painel: [checkin.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca/src/services/checkin.ts#L68-L130) retorna `"Evento cancelado"` quando o código pertence ao evento e `event.status === 'cancelled'`, e `getEventDashboard` retorna `availableSeats = 0` quando `eventStatus === 'cancelled'`, somando receita apenas de `confirmed`.
- **Saída literal observada em HTTP real**:
  ```text
  IT-F07-03 Dashboard stats: {"Confirmados":"0","Pendentes":"0","Check-ins":"0","Vagas disponíveis":"0","Receita":"R$ 0,00","Estornados":"1"}
  IT-F07-03 Vitrine: e3InVitrine=false GET /events/evt_93b7a735cefd9387 status=404
  IT-F07-03 Partner API: e3InPartnerAfter=false POST /purchases status=404 body={"error":"event_not_available"}
  IT-F07-03 Check-in T6 (WSG2YQZ4): status=200 containsEventoCancelado=true
  IT-F07-03 /my-tickets (E3 Vitrine Labels 1796056903367): rows=2 hasEstornado=true hasCancelado=true
  ALL LIVE HTTP F07 VERIFICATIONS PASSED
  ```
  *(Nota: a verificação dos rótulos `estornado` e `cancelado` em `/my-tickets` foi executada em evento auxiliar `E3 Vitrine Labels` com compras via vitrine usando cartões `0001` e `0003`, preservando a contagem exata `Estornados: 1` no painel de `E3`.)*

---

## 3. Limpeza do Ambiente (`npm run down`)

- **Comando executado**: `npm run down` + verificação `docker ps -a --filter "name=catraca"`
- **Saída literal observada** (código `0`):
  ```text
  > catraca@1.0.0 down
  > node scripts/down.mjs

   Container catraca-app-1  Stopping
   Container catraca-app-1  Stopped
   Container catraca-app-1  Removing
   Container catraca-app-1  Removed
   Container catraca-db-1  Stopping
   Container catraca-db-1  Stopped
   Container catraca-db-1  Removing
   Container catraca-db-1  Removed
   Network catraca_default  Removing
   Network catraca_default  Removed
  Catraca stopped.
  CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
  ```

---

## 4. Tabela de Rastreabilidade (PRD → Contrato → Evidência)

| Critério do PRD | Item do Contrato | Cobertura em `npm run gates` | Cobertura HTTP ao vivo (`localhost:3000`, `GATEWAY_DELAY_SCALE=1`) | Veredito |
|-----------------|------------------|------------------------------|-------------------------------------------------------------------|----------|
| `CA-F07-01` (R11) | `IT-F07-01` | Subteste 26 (`f07.test.ts`) | `POST /organizer/events/$E3/cancel` (`303`), `POST .../edit` (`409`), `POST .../publish` (`409`), UI sem formulários | **APROVADO** |
| `CA-F07-02` (R11) | `IT-F07-02` | Subteste 26 (`f07.test.ts`) | `T6`→`refunded` e `T5`→`cancelled` em +8ms; após +46s `T5` segue `cancelled` e `T6` segue `refunded` | **APROVADO** |
| `CF-F07-F01` (F01 → F07, R13) | `IT-F07-01` | Subteste 26 (`f07.test.ts`) | Org B `POST /organizer/events/$E3/cancel` retorna `403` sem vazar nome nem cancelar `E3` | **APROVADO** |
| `CF-F07-F02` (F02 → F07, R11) | `IT-F07-01` | Subteste 26 (`f07.test.ts`) | Bloqueio na UI e `409` em `POST .../edit`, `POST .../publish` e segundo `POST .../cancel` | **APROVADO** |
| `CF-F07-F03` (F03 → F07, R11) | `IT-F07-02` | Subteste 26 (`f07.test.ts`) | Gateway `0003` tardio (>45s) não sobrescreve `T5` (`cancelled`) | **APROVADO** |
| `CF-F07-F04` (F04 → F07, R02, R05, R11) | `IT-F07-03` | Subteste 26 (`f07.test.ts`) | `E3` fora de `GET /`, `GET /events/$E3` (`404`), rótulos `estornado` e `cancelado` em `/my-tickets` | **APROVADO** |
| `CF-F07-F05` (F05 → F07, R02, R11) | `IT-F07-03` | Subteste 26 (`f07.test.ts`) | `E3` fora de `GET /api/partner/events` e `POST /api/partner/events/$E3/purchases` → `404 {"error":"event_not_available"}` | **APROVADO** |
| `CF-F07-F06` (F06 → F07, R05, R10, R11, R12) | `IT-F07-03` | Subteste 26 (`f07.test.ts`) | Check-in `T6` → `Evento cancelado`; painel: `Confirmados 0`, `Pendentes 0`, `Check-ins 0`, `Vagas disponíveis 0`, `Receita R$ 0,00`, `Estornados 1` | **APROVADO** |

---

## Veredito Geral

**APROVADO** — Todos os itens verificáveis do contrato `docs/features/F07-event-cancellation/contract.md` (`IT-F07-01`, `IT-F07-02`, `IT-F07-03`), todos os 26 testes de `npm run gates` e todas as verificações HTTP ao vivo com `GATEWAY_DELAY_SCALE=1` passaram integralmente, sem alterações no código da feature.
