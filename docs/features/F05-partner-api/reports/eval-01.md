# Relatório de Avaliação Independente — F05 (`F05-partner-api`)

- **Feature**: `F05-partner-api` — API de Parceiros
- **Data da avaliação**: `2026-11-30`
- **Branch / Commit avaliado**: `feat/F05-partner-api` (`82019fe4d808d7781736a5998253f715c76e553e`)
- **Ferramenta e modelo**: `Antigravity Subagent (Evaluator) / Gemini 4 Hydrogen`
- **Contrato de referência**: `docs/features/F05-partner-api/contract.md`
- **Veredito geral final**: **APROVADO**

---

## Veredito por Item do Contrato

| Item | Descrição | Veredito |
|------|-----------|----------|
| `IT-F05-01` | Autenticação `X-Api-Key` nas 3 rotas | **APROVADO** |
| `IT-F05-02` | Listagem de eventos publicados vs rascunho (R02, R05) | **APROVADO** |
| `IT-F05-03` | Ordem de erros na compra e consulta de ticket (R02, R06, R09) | **APROVADO** |
| `IT-F05-04` | Rajada concorrente de 30 compras e fluxo assíncrono `0004` -> `declined` (R05, R07, R08) | **APROVADO** |

---

## Evidências Literais por Item

### 1. Bateria Automatizada (`npm run gates`)
- **Comando executado**:
  ```powershell
  npm run gates
  ```
- **Saída literal observada (código `0`)**:
  ```text
  TAP version 13
  # Subtest: health endpoint returns ok
  ok 1 - health endpoint returns ok
    ---
    duration_ms: 695.873645
    type: 'test'
    ...
  # Subtest: seed accounts exist and can login; participant cannot access /organizer
  ok 2 - seed accounts exist and can login; participant cannot access /organizer
    ---
    duration_ms: 110.284294
    type: 'test'
    ...
  # Subtest: partner API key middleware rejects missing or wrong key with 401 unauthorized
  ok 3 - partner API key middleware rejects missing or wrong key with 401 unauthorized
    ---
    duration_ms: 12.655159
    type: 'test'
    ...
  # Subtest: unit: parsePriceToCents accepts valid BRL formats and rejects <= 0 or invalid
  ok 4 - unit: parsePriceToCents accepts valid BRL formats and rejects <= 0 or invalid
    ---
    duration_ms: 391.262748
    type: 'test'
    ...
  # Subtest: unit: parseStartsAt and formatStartsAtForInput handle America/Sao_Paulo and R01 future check
  ok 5 - unit: parseStartsAt and formatStartsAtForInput handle America/Sao_Paulo and R01 future check
    ---
    duration_ms: 16.64396
    type: 'test'
    ...
  # Subtest: IT-F02-01 & IT-F02-02: create draft event, reject past date, manage URL, and explicit publish
  ok 6 - IT-F02-01 & IT-F02-02: create draft event, reject past date, manage URL, and explicit publish
    ---
    duration_ms: 157.791242
    type: 'test'
    ...
  # Subtest: IT-F02-03: capacity reduction below occupied seats is rejected; increase & price change preserve existing ticket prices (R03, R05)
  ok 7 - IT-F02-03: capacity reduction below occupied seats is rejected; increase & price change preserve existing ticket prices (R03, R05)
    ---
    duration_ms: 74.422869
    type: 'test'
    ...
  # Subtest: IT-F02-04: strict organizer isolation (Org B, participant, visitor) without data leak (R13)
  ok 8 - IT-F02-04: strict organizer isolation (Org B, participant, visitor) without data leak (R13)
    ---
    duration_ms: 158.340064
    type: 'test'
    ...
  # Subtest: IT-F03-01: rejects invalid card numbers before inserting ticket and reserves pending immediately
  ok 9 - IT-F03-01: rejects invalid card numbers before inserting ticket and reserves pending immediately
    ---
    duration_ms: 319.517433
    type: 'test'
    ...
  # Subtest: IT-F03-02: real concurrency enforces capacity 5 across 2 rounds of 30 parallel reserveTicket calls
  ok 10 - IT-F03-02: real concurrency enforces capacity 5 across 2 rounds of 30 parallel reserveTicket calls
    ---
    duration_ms: 204.358597
    type: 'test'
    ...
  # Subtest: IT-F03-03: resolveGatewayBehavior delay windows (scale=1) and async gateway status + seat release
  ok 11 - IT-F03-03: resolveGatewayBehavior delay windows (scale=1) and async gateway status + seat release
    ---
    duration_ms: 883.676405
    type: 'test'
    ...
  # Subtest: IT-F03-04: preserves unit_price_cents after price change and guards against cancelled events / non-pending status
  ok 12 - IT-F03-04: preserves unit_price_cents after price change and guards against cancelled events / non-pending status
    ---
    duration_ms: 885.905188
    type: 'test'
    ...
  # Subtest: IT-F05-01: rejects missing or invalid X-Api-Key with 401 unauthorized on all 3 routes
  ok 13 - IT-F05-01: rejects missing or invalid X-Api-Key with 401 unauthorized on all 3 routes
    ---
    duration_ms: 598.671205
    type: 'test'
    ...
  # Subtest: IT-F05-02: GET /api/partner/events lists only published non-cancelled events with exact contract fields
  ok 14 - IT-F05-02: GET /api/partner/events lists only published non-cancelled events with exact contract fields
    ---
    duration_ms: 43.280119
    type: 'test'
    ...
  # Subtest: IT-F05-03: strict error ordering 422 -> 404 -> 409 -> 202 and ticket lookup across channels
  ok 15 - IT-F05-03: strict error ordering 422 -> 404 -> 409 -> 202 and ticket lookup across channels
    ---
    duration_ms: 232.343397
    type: 'test'
    ...
  # Subtest: IT-F05-04(a): card ending in 0004 occupies seat while pending and frees seat when declined
  ok 16 - IT-F05-04(a): card ending in 0004 occupies seat while pending and frees seat when declined
    ---
    duration_ms: 794.330428
    type: 'test'
    ...
  # Subtest: IT-F05-04(b): 2 rounds of 30 concurrent HTTP POST bursts on capacity-5 events produce exactly 5x 202 and 25x 409
  ok 17 - IT-F05-04(b): 2 rounds of 30 concurrent HTTP POST bursts on capacity-5 events produce exactly 5x 202 and 25x 409
    ---
    duration_ms: 324.605815
    type: 'test'
    ...
  1..17
  # tests 17
  # suites 0
  # pass 17
  # fail 0
  # cancelled 0
  # skipped 0
  # todo 0
  # duration_ms 2417.775475
  ```

---

### 2. Verificação HTTP ao Vivo (`npm run up` em `http://localhost:3000`, `GATEWAY_DELAY_SCALE=1`)

Ambiente iniciado com `npm run up`:
```text
Container catraca-wt-f05-db-1  Healthy
Container catraca-wt-f05-app-1  Healthy
Catraca is up at http://localhost:3000
```

#### `IT-F05-01` — Autenticação `X-Api-Key` nas 3 rotas
- **Veredito**: **APROVADO**
- **Evidência observada**:
  - Chamadas HTTP reais a `GET /api/partner/events`, `POST /api/partner/events/x/purchases` e `GET /api/partner/tickets/x` sem header `X-Api-Key` e com chave inválida (`wrong-key-999`) retornaram todas `401 {"error":"unauthorized"}`:
    ```json
    [
      {"route":"GET /api/partner/events","noKey":{"status":401,"body":{"error":"unauthorized"}},"badKey":{"status":401,"body":{"error":"unauthorized"}}},
      {"route":"POST /api/partner/events/x/purchases","noKey":{"status":401,"body":{"error":"unauthorized"}},"badKey":{"status":401,"body":{"error":"unauthorized"}}},
      {"route":"GET /api/partner/tickets/x","noKey":{"status":401,"body":{"error":"unauthorized"}},"badKey":{"status":401,"body":{"error":"unauthorized"}}}
    ]
    ```
  - Cobertura complementar confirmada em `gates` (`ok 13 - IT-F05-01`).

#### `IT-F05-02` — Listagem de eventos publicados vs rascunho (R02, R05)
- **Veredito**: **APROVADO**
- **Evidência observada**:
  - Organizador A (`org-a@catraca.local`) autenticado via `POST /login` criou um evento `draft` (`evt_646d356f8e6a6eff`) e um evento `published` (`evt_ede040f4dea1526c`, lotação `2`, preço `100,00`).
  - `GET /api/partner/events` com `X-Api-Key: catraca-partner-dev-key-2026` retornou HTTP `200` contendo exclusivamente o evento publicado com `priceCents: 10000` e `availableSeats: 2`, omitindo o evento `draft`:
    ```json
    {"status":200,"draftId":"evt_646d356f8e6a6eff","draftPresent":false,"publishedItem":{"id":"evt_ede040f4dea1526c","name":"Eval Published 1796056250372","startsAt":"2027-07-11T23:00:00.000Z","priceCents":10000,"availableSeats":2},"totalReturned":1}
    ```
  - Cobertura complementar confirmada em `gates` (`ok 14 - IT-F05-02`).

#### `IT-F05-03` — Ordem de erros na compra e consulta de ticket (R02, R06, R09)
- **Veredito**: **APROVADO**
- **Evidência observada**:
  - **(a)** `POST /api/partner/events/evento-inexistente/purchases` com `cardNumber: "123"` e `POST /api/partner/events/evt_646d356f8e6a6eff/purchases` (evento `draft`) com `buyerEmail: "invalid-email"` retornaram ambos `422 {"error":"invalid_request"}`, confirmando prioridade da validação de payload antes da busca do evento.
  - **(b)** Corpo válido em evento `draft` (`evt_646d356f8e6a6eff`) e em evento inexistente (`evento-inexistente`) retornou `404 {"error":"event_not_available"}`.
  - **(c)** Corpo válido em evento publicado com vaga (`evt_ede040f4dea1526c`) retornou `202` com `ticketId`, `code` e `status: "pending"`.
  - **(d)** `GET /api/partner/tickets/inexistente` retornou `404 {"error":"ticket_not_found"}`. Consulta a ingresso inserido no PostgreSQL com `channel = 'vitrine'` (`vitrine-eval-1796056250372`) retornou `200` com `checkedIn: false` (booleano) e todos os campos esperados:
    ```json
    {
      "a_badCardNonExistent":{"status":422,"body":{"error":"invalid_request"}},
      "a_badEmailDraft":{"status":422,"body":{"error":"invalid_request"}},
      "b_draftPurchase":{"status":404,"body":{"error":"event_not_available"}},
      "b_missingPurchase":{"status":404,"body":{"error":"event_not_available"}},
      "c_okPurchase":{"status":202,"body":{"ticketId":"tkt_9061da9ab6009d94","code":"A2VPQ3D8","status":"pending"}},
      "d_missingTicket":{"status":404,"body":{"error":"ticket_not_found"}},
      "d_vitrineLookup":{"status":200,"body":{"ticketId":"vitrine-eval-1796056250372","code":"V6250372","eventId":"evt_5cf30e0a4557a0eb","status":"confirmed","checkedIn":false}}
    }
    ```
  - Cobertura complementar confirmada em `gates` (`ok 15 - IT-F05-03`).

#### `IT-F05-04` — Rajada concorrente de 30 compras e fluxo assíncrono `0004` -> `declined` (R05, R07, R08)
- **Veredito**: **APROVADO**
- **Evidência observada**:
  - **(a)** No evento `evt_ede040f4dea1526c` com `availableSeats: 1` restante, a compra com cartão `4000000000000004` retornou `202` (`tkt_b246b32e8e7b924a`, `status: "pending"`). Tentativa imediata antes de 30s retornou `409 {"error":"sold_out"}` com `availableSeatsDuringPending: 0`. Após espera de `42017ms`, `GET /api/partner/tickets/tkt_b246b32e8e7b924a` retornou `200` com `status: "declined"` e `GET /api/partner/events` confirmou `availableSeats: 1` restaurado:
    ```json
    {"availableSeatsBefore":1,"slowPurchase":{"status":202,"body":{"ticketId":"tkt_b246b32e8e7b924a","code":"BWKXSKM9","status":"pending"}},"immediateSoldOut":{"status":409,"body":{"error":"sold_out"}},"availableSeatsDuringPending":0,"waitedMs":42017,"slowTicketAfterGateway":{"status":200,"body":{"ticketId":"tkt_b246b32e8e7b924a","code":"BWKXSKM9","eventId":"evt_ede040f4dea1526c","status":"declined","checkedIn":false}},"availableSeatsAfterDecline":1}
    ```
  - **(b)** Em 2 eventos novos publicados de lotação `5` (`evt_ae3dde1d6d1722cf` e `evt_421af75780066948`), o disparo simultâneo de 30 `POST` HTTP paralelos por rodada com cartão `4000000000000001` produziu exatamente `5` respostas `202` e `25` respostas `409` (`sold_out`) em ambas as rodadas, zerando `availableSeats` (`0`):
    ```json
    [
      {"round":1,"eventId":"evt_ae3dde1d6d1722cf","totalRequests":30,"count202":5,"count409":25,"otherStatuses":[],"availableSeatsAfter":0},
      {"round":2,"eventId":"evt_421af75780066948","totalRequests":30,"count202":5,"count409":25,"otherStatuses":[],"availableSeatsAfter":0}
    ]
    ```
  - Cobertura complementar confirmada em `gates` (`ok 16 - IT-F05-04(a)` e `ok 17 - IT-F05-04(b)`).

---

## Limpeza Pós-Avaliação

- Executado `npm run down` no worktree `catraca-wt-f05`, encerrando e removendo containers e rede do Docker Compose, deixando portas e ambiente limpos.

---

## Tabela de Rastreabilidade PRD → Contrato Confirmada

| Critério do PRD | Itens do Contrato | Status |
|-----------------|-------------------|--------|
| `CA-F05-01` (R02, R05) | `IT-F05-02` | **Confirmado (APROVADO)** |
| `CA-F05-02` (R02, R06, R07) | `IT-F05-03`, `IT-F05-04` | **Confirmado (APROVADO)** |
| `CA-F05-03` (R08, R09) | `IT-F05-03`, `IT-F05-04` | **Confirmado (APROVADO)** |
| `CF-F05-F01` (F01 → F05) | `IT-F05-01` | **Confirmado (APROVADO)** |
| `CF-F05-F02` (F02 → F05, R02) | `IT-F05-02`, `IT-F05-03` | **Confirmado (APROVADO)** |
| `CF-F05-F03` (F03 → F05, R05, R07, R08) | `IT-F05-04` | **Confirmado (APROVADO)** |

---

## Veredito Geral Final

**APROVADO** — Todos os itens verificáveis do contrato (`IT-F05-01` a `IT-F05-04`) e os critérios correspondentes do PRD (`CA-F05-01` a `CA-F05-03` e `CF-F05-F01` a `CF-F05-F03`) foram validados com sucesso via `npm run gates` e chamadas HTTP reais em `http://localhost:3000` sobre o commit `82019fe4d808d7781736a5998253f715c76e553e`, sem alterações em arquivos de código.
