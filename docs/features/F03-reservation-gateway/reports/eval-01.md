# Relatório de Avaliação Independente — F03 (`F03-reservation-gateway`)

- **Feature**: `F03-reservation-gateway` — Motor de Reserva Atômica e Gateway Simulado
- **Data da avaliação**: `2026-11-30`
- **Branch / Commit avaliado**: `feat/F03-reservation-gateway` (`fc5bdf0400ba85e9df02a3fed1dba837186fac1d`)
- **Ferramenta e modelo**: `Antigravity Subagent (Evaluator) / Gemini 4 Hydrogen`
- **Contrato de referência**: `docs/features/F03-reservation-gateway/contract.md`
- **Veredito geral final**: **APROVADO**

---

## Veredito por Item do Contrato

| Item | Descrição | Veredito |
|------|-----------|----------|
| `IT-F03-01` | Reserva imediata como `pending` e validação de 16 dígitos (R05, R06, R09) | **APROVADO** |
| `IT-F03-02` | Garantia de lotação sob concorrência extrema (R07) | **APROVADO** |
| `IT-F03-03` | Comportamento assíncrono do gateway e liberação de vaga (R05, R08) | **APROVADO** |
| `IT-F03-04` | Imunidade a alterações futuras de preço e eventos cancelados (R03, R11, R12) | **APROVADO** |

---

## Evidências Literais por Item

### 1. Bateria Automatizada (`npm run gates`)
- **Comando executado**:
  ```powershell
  npm run gates
  ```
  (executa `docker compose build app`, `docker compose up -d db --wait`, e `docker compose run --rm --no-deps -e DATABASE_URL=postgres://catraca:catraca@db:5432/catraca_test -e GATEWAY_DELAY_SCALE=0.02 -e PARTNER_API_KEY=catraca-partner-dev-key-2026 app sh -c "npx tsc --noEmit && node --test dist/tests/*.test.js"`).
- **Saída literal observada (código `0`)**:
  ```text
  TAP version 13
  # Subtest: health endpoint returns ok
  ok 1 - health endpoint returns ok
    ---
    duration_ms: 631.759905
    type: 'test'
    ...
  # Subtest: seed accounts exist and can login; participant cannot access /organizer
  ok 2 - seed accounts exist and can login; participant cannot access /organizer
    ---
    duration_ms: 134.677315
    type: 'test'
    ...
  # Subtest: partner API key middleware rejects missing or wrong key with 401 unauthorized
  ok 3 - partner API key middleware rejects missing or wrong key with 401 unauthorized
    ---
    duration_ms: 22.681509
    type: 'test'
    ...
  # Subtest: IT-F03-01: rejects invalid card numbers before inserting ticket and reserves pending immediately
  ok 4 - IT-F03-01: rejects invalid card numbers before inserting ticket and reserves pending immediately
    ---
    duration_ms: 589.829298
    type: 'test'
    ...
  # Subtest: IT-F03-02: real concurrency enforces capacity 5 across 2 rounds of 30 parallel reserveTicket calls
  ok 5 - IT-F03-02: real concurrency enforces capacity 5 across 2 rounds of 30 parallel reserveTicket calls
    ---
    duration_ms: 251.395638
    type: 'test'
    ...
  # Subtest: IT-F03-03: resolveGatewayBehavior delay windows (scale=1) and async gateway status + seat release
  ok 6 - IT-F03-03: resolveGatewayBehavior delay windows (scale=1) and async gateway status + seat release
    ---
    duration_ms: 819.51737
    type: 'test'
    ...
  # Subtest: IT-F03-04: preserves unit_price_cents after price change and guards against cancelled events / non-pending status
  ok 7 - IT-F03-04: preserves unit_price_cents after price change and guards against cancelled events / non-pending status
    ---
    duration_ms: 950.407425
    type: 'test'
    ...
  1..7
  # tests 7
  # suites 0
  # pass 7
  # fail 0
  # cancelled 0
  # skipped 0
  # todo 0
  # duration_ms 2765.373615
  ```

---

### 2. Verificação Direta em Container Isolado (`GATEWAY_DELAY_SCALE=1`)

Executado via:
```powershell
docker compose up -d db --wait
docker compose run --rm --no-deps -e DATABASE_URL=postgres://catraca:catraca@db:5432/catraca_test -e GATEWAY_DELAY_SCALE=1 app node -e ...
```

#### `IT-F03-01` — Reserva imediata como `pending` e validação de 16 dígitos (R05, R06, R09)
- **Veredito**: **APROVADO**
- **Evidência observada**:
  - Cartão inválido `"123"` rejeitado com `TicketError` (`INVALID_CARD`) antes de inserir qualquer linha em `tickets`:
    ```text
    CHECK_IT_F03_01_INVALID: {"code":"INVALID_CARD","ticketsInserted":0}
    ```
  - Cartão válido `"4000000000000001"` retornou em `6ms` (`< 500ms`) com `status: 'pending'`, código único de 8 caracteres (`BLQ8UH5K`), `unitPriceCents: 10000` (preço vigente do evento) e redução imediata de 1 vaga em `getEventAvailability` (`capacity: 5`, `occupiedSeats: 1`, `availableSeats: 4`):
    ```text
    CHECK_IT_F03_01_VALID: {"elapsedMs":6,"status":"pending","codeLen":8,"code":"BLQ8UH5K","unitPriceCents":10000,"avail1":{"capacity":5,"occupiedSeats":1,"availableSeats":4}}
    ```
  - Cobertura complementar confirmada em `gates` (`ok 4 - IT-F03-01`).

#### `IT-F03-02` — Garantia de lotação sob concorrência extrema (R07)
- **Veredito**: **APROVADO**
- **Evidência observada**:
  - Duas rodadas distintas com eventos novos de lotação `5`, cada uma com `Promise.all` de 30 chamadas simultâneas a `reserveTicket` (`src/services/tickets.ts` utilizando `SELECT ... FROM events WHERE id = $1 FOR UPDATE` em transação PostgreSQL via `pool` com `max: 40`):
    ```text
    CHECK_IT_F03_02_ROUND_1: {"pendingCount":5,"soldOutCount":25,"dbCount":5}
    CHECK_IT_F03_02_ROUND_2: {"pendingCount":5,"soldOutCount":25,"dbCount":5}
    ```
  - Em ambas as rodadas, exatamente 5 reservas retornaram `pending`, 25 falharam com `SOLD_OUT`, e `COUNT(*)` de ingressos ativos (`status IN ('pending', 'confirmed')`) no PostgreSQL foi exatamente `5`.
  - Cobertura complementar confirmada em `gates` (`ok 5 - IT-F03-02`).

#### `IT-F03-03` — Comportamento assíncrono do gateway e liberação de vaga (R05, R08)
- **Veredito**: **APROVADO**
- **Evidência observada**:
  - `resolveGatewayBehavior` no modo padrão (`GATEWAY_DELAY_SCALE=1`, 20 amostras por cartão) confirmando faixas exatas `2000..5000ms` para `0001`, `0002`, `9999` e `30000..40000ms` para `0003`, `0004`:
    ```text
    CHECK_IT_F03_03_BEHAVIOR_SCALE_1: {"9999":{"status":"declined","baseRange":[2000,5000],"minObserved":2084,"maxObserved":4966},"0001":{"status":"confirmed","baseRange":[2000,5000],"minObserved":2197,"maxObserved":4994},"0002":{"status":"declined","baseRange":[2000,5000],"minObserved":2028,"maxObserved":4912},"0003":{"status":"confirmed","baseRange":[30000,40000],"minObserved":30358,"maxObserved":38651},"0004":{"status":"declined","baseRange":[30000,40000],"minObserved":30450,"maxObserved":39423}}
    ```
  - Aplicação via `applyGatewayResult` e verificação pós-decisão em evento de lotação `5`: `0001` e `0003` passaram a `confirmed`; `0002`, `0004` e `9999` passaram a `declined`, liberando 3 vagas em `getEventAvailability` (`occupiedSeats: 2`, `availableSeats: 3`):
    ```text
    CHECK_IT_F03_03_APPLY_AND_RELEASE: {"gwTickets":[{"last4":"0001","expected":"confirmed","applied":true,"actual":"confirmed"},{"last4":"0002","expected":"declined","applied":true,"actual":"declined"},{"last4":"0003","expected":"confirmed","applied":true,"actual":"confirmed"},{"last4":"0004","expected":"declined","applied":true,"actual":"declined"},{"last4":"9999","expected":"declined","applied":true,"actual":"declined"}],"availAfterGw":{"capacity":5,"occupiedSeats":2,"availableSeats":3}}
    ```
  - Fluxo assíncrono completo via `waitForPendingGatewayDecisions()` e reabertura de compra após recusa também confirmados em `gates` (`ok 6 - IT-F03-03`).

#### `IT-F03-04` — Imunidade a alterações futuras de preço e eventos cancelados (R03, R11, R12)
- **Veredito**: **APROVADO**
- **Evidência observada**:
  - Primeiro ingresso comprado com `events.price_cents = 10000` preservou `unitPriceCents = 10000` após atualização do evento para `15000`; segundo ingresso gravou `unitPriceCents = 15000`.
  - Após `tp1` passar a `confirmed`, chamada tardia `applyGatewayResult(tp1.id, 'declined')` retornou `false` e manteve `status = 'confirmed'`.
  - Após evento mudar para `status = 'cancelled'`, `applyGatewayResult(tp2.id, 'confirmed')` retornou `false`, mantendo `tp2.status = 'pending'` sem sobrescrever, e `getEventAvailability` retornou `availableSeats: 0`:
    ```text
    CHECK_IT_F03_04: {"tp1UnitPrice":10000,"tp2UnitPrice":15000,"tp1Applied":true,"tp1LateOverwrite":false,"tp1FinalStatus":"confirmed","tp2CancelledGuard":false,"tp2StatusAfterCancelledGuard":"pending","availCancelled":{"capacity":5,"occupiedSeats":2,"availableSeats":0}}
    DIRECT_VERIFICATION_OK
    ```
  - Cobertura complementar confirmada em `gates` (`ok 7 - IT-F03-04`).

---

## Limpeza Pós-Avaliação

- Executado `docker compose down --remove-orphans` no worktree `catraca-wt-f03`, encerrando e removendo containers e rede isolada sem expor ou interferir na porta `3000` do host.

---

## Tabela de Rastreabilidade PRD → Contrato Confirmada

| Critério do PRD | Itens do Contrato | Status |
|-----------------|-------------------|--------|
| `CA-F03-01` (R05, R06, R09) | `IT-F03-01` | **Confirmado (APROVADO)** |
| `CA-F03-02` (R07) | `IT-F03-02` | **Confirmado (APROVADO)** |
| `CA-F03-03` (R05, R08) | `IT-F03-03` | **Confirmado (APROVADO)** |
| `CA-F03-04` (R03, R12) | `IT-F03-04` | **Confirmado (APROVADO)** |
| `CF-F03-F01` (F01 → F03, R07) | `IT-F03-02` | **Confirmado (APROVADO)** |

---

## Veredito Geral Final

**APROVADO** — Todos os itens verificáveis do contrato (`IT-F03-01` a `IT-F03-04`) e os critérios correspondentes do PRD (`CA-F03-01` a `CA-F03-04` e `CF-F03-F01`) foram validados com sucesso em execução real sobre o commit `fc5bdf0400ba85e9df02a3fed1dba837186fac1d`, sem alterações em arquivos de código.
