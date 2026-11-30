# Relatório de Avaliação Independente — F06 (`F06-checkin-panel`)

- **Feature**: `F06-checkin-panel` — Check-in e Painel do Evento
- **Data**: `2026-11-30`
- **Branch / Commit avaliado**: `feat/F06-checkin-panel` (`7f9979bfb337ba4ec84106a04eb6fcebfb6b8632`)
- **Ferramenta e modelo**: `Antigravity Subagent (Evaluator) / Gemini 4 Hydrogen`
- **Contrato de referência**: [contract.md](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca-wt-f06/docs/features/F06-checkin-panel/contract.md)
- **Veredito geral**: **APROVADO**

---

## Veredito por Item

| Item | Descrição | Veredito |
|------|-----------|----------|
| `IT-F06-01` | Ordem exata de mensagens no Check-in (R10) | **APROVADO** |
| `IT-F06-02` | Painel com múltiplos preços, vitrine + API e check-in (R03, R05, R12) | **APROVADO** |
| `IT-F06-03` | Bloqueio de redução de lotação e isolamento R13 | **APROVADO** |

> **Observação de escopo de branch paralela (Wave 3)**: Como `feat/F06-checkin-panel` é uma branch paralela da Wave 3 derivada da `main` após `F01`/`F02`/`F03` (sem o merge de `F04-vitrine-checkout` e `F05-partner-api`, contendo em `src/routes/` apenas `auth.ts` e `organizer.ts`), os ingressos de teste nas verificações vivas foram inseridos diretamente no PostgreSQL nos canais `'vitrine'` e `'partner'`, e a verificação de `checkedIn: true` foi confirmada diretamente na coluna `tickets.checked_in` no PostgreSQL e via `getTicketById()` nos testes automatizados.

---

## 1. Gates Automatizados (`npm run gates`)

- **Comando executado**:
  ```powershell
  cd "c:\Users\Felipe Fonseca\Documents\01. primeiro_projeto\Projetos Full Cycle\Nova pasta\catraca-wt-f06"; npm run gates
  ```
- **Resultado**: Código de saída `0` (`15` testes executados, `15` aprovados, `0` falhas, `0` ignorados).
- **Saída literal observada**:
  ```text
  > catraca@1.0.0 gates
  > node scripts/gates.mjs

  ...
   app  Built
   Network catraca-wt-f06_default  Creating
   Network catraca-wt-f06_default  Created
   Container catraca-wt-f06-db-1  Creating
   Container catraca-wt-f06-db-1  Created
   Container catraca-wt-f06-db-1  Starting
   Container catraca-wt-f06-db-1  Started
   Container catraca-wt-f06-db-1  Waiting
   Container catraca-wt-f06-db-1  Healthy
  CREATE DATABASE
  TAP version 13
  # Subtest: health endpoint returns ok
  ok 1 - health endpoint returns ok
    ---
    duration_ms: 697.800701
    type: 'test'
    ...
  # Subtest: seed accounts exist and can login; participant cannot access /organizer
  ok 2 - seed accounts exist and can login; participant cannot access /organizer
    ---
    duration_ms: 128.123082
    type: 'test'
    ...
  # Subtest: partner API key middleware rejects missing or wrong key with 401 unauthorized
  ok 3 - partner API key middleware rejects missing or wrong key with 401 unauthorized
    ---
    duration_ms: 7.125936
    type: 'test'
    ...
  # Subtest: unit: parsePriceToCents accepts valid BRL formats and rejects <= 0 or invalid
  ok 4 - unit: parsePriceToCents accepts valid BRL formats and rejects <= 0 or invalid
    ---
    duration_ms: 378.741652
    type: 'test'
    ...
  # Subtest: unit: parseStartsAt and formatStartsAtForInput handle America/Sao_Paulo and R01 future check
  ok 5 - unit: parseStartsAt and formatStartsAtForInput handle America/Sao_Paulo and R01 future check
    ---
    duration_ms: 16.756502
    type: 'test'
    ...
  # Subtest: IT-F02-01 & IT-F02-02: create draft event, reject past date, manage URL, and explicit publish
  ok 6 - IT-F02-01 & IT-F02-02: create draft event, reject past date, manage URL, and explicit publish
    ---
    duration_ms: 154.26386
    type: 'test'
    ...
  # Subtest: IT-F02-03: capacity reduction below occupied seats is rejected; increase & price change preserve existing ticket prices (R03, R05)
  ok 7 - IT-F02-03: capacity reduction below occupied seats is rejected; increase & price change preserve existing ticket prices (R03, R05)
    ---
    duration_ms: 72.981774
    type: 'test'
    ...
  # Subtest: IT-F02-04: strict organizer isolation (Org B, participant, visitor) without data leak (R13)
  ok 8 - IT-F02-04: strict organizer isolation (Org B, participant, visitor) without data leak (R13)
    ---
    duration_ms: 179.636446
    type: 'test'
    ...
  # Subtest: IT-F03-01: rejects invalid card numbers before inserting ticket and reserves pending immediately
  ok 9 - IT-F03-01: rejects invalid card numbers before inserting ticket and reserves pending immediately
    ---
    duration_ms: 289.509767
    type: 'test'
    ...
  # Subtest: IT-F03-02: real concurrency enforces capacity 5 across 2 rounds of 30 parallel reserveTicket calls
  ok 10 - IT-F03-02: real concurrency enforces capacity 5 across 2 rounds of 30 parallel reserveTicket calls
    ---
    duration_ms: 194.211002
    type: 'test'
    ...
  # Subtest: IT-F03-03: resolveGatewayBehavior delay windows (scale=1) and async gateway status + seat release
  ok 11 - IT-F03-03: resolveGatewayBehavior delay windows (scale=1) and async gateway status + seat release
    ---
    duration_ms: 864.619537
    type: 'test'
    ...
  # Subtest: IT-F03-04: preserves unit_price_cents after price change and guards against cancelled events / non-pending status
  ok 12 - IT-F03-04: preserves unit_price_cents after price change and guards against cancelled events / non-pending status
    ---
    duration_ms: 776.752447
    type: 'test'
    ...
  # Subtest: IT-F06-01: check-in evaluates R10 rules in strict priority order
  ok 13 - IT-F06-01: check-in evaluates R10 rules in strict priority order
    ---
    duration_ms: 1419.754603
    type: 'test'
    ...
  # Subtest: IT-F06-02: dashboard consolidates vitrine + API, multi-price revenue (R$ 350,00), check-ins and refunded counts
  ok 14 - IT-F06-02: dashboard consolidates vitrine + API, multi-price revenue (R$ 350,00), check-ins and refunded counts
    ---
    duration_ms: 225.995917
    type: 'test'
    ...
  # Subtest: IT-F06-03: blocks capacity reduction below occupied seats and enforces strict R13 isolation on panel & check-in
  ok 15 - IT-F06-03: blocks capacity reduction below occupied seats and enforces strict R13 isolation on panel & check-in
    ---
    duration_ms: 898.617707
    type: 'test'
    ...
  1..15
  # tests 15
  # suites 0
  # pass 15
  # fail 0
  # cancelled 0
  # skipped 0
  # todo 0
  # duration_ms 2728.111759
   Container catraca-wt-f06-db-1  Stopping
   Container catraca-wt-f06-db-1  Stopped
   Container catraca-wt-f06-db-1  Removing
   Container catraca-wt-f06-db-1  Removed
   Network catraca-wt-f06_default  Removing
   Network catraca-wt-f06_default  Removed
  ```

---

## 2. Verificações Reais HTTP + PostgreSQL (`npm run up` → `http://localhost:3000`)

Ambiente iniciado via `npm run up` (código `0`):
```text
 Container catraca-wt-f06-db-1  Healthy
 Container catraca-wt-f06-app-1  Healthy
Catraca is up at http://localhost:3000
```

### `IT-F06-01` — Ordem exata de mensagens no Check-in (R10)
- **Veredito**: **APROVADO**
- **Evidência de código**: [checkin.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca-wt-f06/src/services/checkin.ts#L38-L93) implementa `performCheckIn` em transação PostgreSQL com `SELECT ... FROM events WHERE id = $1 FOR UPDATE` e avalia exatamente na ordem R10: (1) ingresso inexistente ou de outro evento -> `Ingresso inválido para este evento`, (2) `event.status === 'cancelled'` -> `Evento cancelado`, (3) `ticket.status !== 'confirmed'` -> `Ingresso não confirmado`, (4) `ticket.checked_in === true` -> `Ingresso já utilizado`, (5) marca `checked_in = TRUE, checked_in_at = NOW()` -> `Entrada liberada`.
- **Saída literal observada em HTTP real (`POST /organizer/events/:id/checkin`) + PostgreSQL**:
  ```text
  --- IT-F06-01 ---
  1a (ZZZZZZZZ): 200 Ingresso inválido para este evento
  1b (other event ORGB0001): 200 Ingresso inválido para este evento
  2a (pending PEND0001): 200 Ingresso não confirmado
  2b (declined DECL0001): 200 Ingresso não confirmado
  3 (confirmed CONF0001 1st): 200 Entrada liberada
  DB checked_in after 1st scan: true|true
  4 (confirmed CONF0001 2nd): 200 Ingresso já utilizado
  5a (cancelled event CONF0001): 200 Evento cancelado
  5b (cancelled event ZZZZZZZZ priority check): 200 Ingresso inválido para este evento
  ```

### `IT-F06-02` — Painel com múltiplos preços, vitrine + API e check-in (R03, R05, R12)
- **Veredito**: **APROVADO**
- **Evidência de código**: [checkin.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca-wt-f06/src/services/checkin.ts#L95-L131) e [organizer.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca-wt-f06/src/routes/organizer.ts#L99-L129) agregam todos os canais (`vitrine` + `partner`) somando `unit_price_cents` dos ingressos `confirmed` para `Receita` e calculando `Confirmados`, `Pendentes`, `Check-ins`, `Vagas disponíveis` e `Estornados`.
- **Ações executadas**:
  1. Evento criado e publicado pelo Organizador A com lotação `3` e preço `100,00`.
  2. Inseridos 2 ingressos `confirmed` a `10000` centavos (1 `vitrine`, 1 `partner`).
  3. Preço alterado para `150,00` via `POST /organizer/events/:id/edit` (HTTP `303`).
  4. Adicionado 1 ingresso `confirmed` a `15000` centavos (`partner`) e 1 ingresso `declined` (`partner`).
  5. Realizado 1 check-in (`MULT0001`) via `POST /organizer/events/:id/checkin` e inspecionada a página `GET /organizer/events/:id`.
- **Saída literal observada**:
  ```text
  --- IT-F06-02 ---
  IT-F06-02 checkin MULT0001: 200 Entrada liberada
  Dashboard values: {"Confirmados":"3","Pendentes":"0","Check-ins":"1","Vagas disponíveis":"0","Receita":"R$ 350,00","Estornados":"0"}
  ```
  *(Confirmação complementar do flag `checked_in` na tabela `tickets` via `gates` subtest 14 com `getTicketById(tktVitrine.id).checkedIn === true` e na verificação PostgreSQL `true|true` em `IT-F06-01`.)*

### `IT-F06-03` — Bloqueio de redução de lotação e isolamento R13
- **Veredito**: **APROVADO**
- **Evidência de código**: [events.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca-wt-f06/src/services/events.ts#L310-L317) rejeita redução de lotação abaixo de `occupiedSeats` (`409 CAPACITY_BELOW_OCCUPIED`); [organizer.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca-wt-f06/src/routes/organizer.ts#L30) exige perfil `organizer` via `requireOrganizer` e [checkin.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca-wt-f06/src/services/checkin.ts#L54-L57) / [organizer.ts](file:///c:/Users/Felipe%20Fonseca/Documents/01.%20primeiro_projeto/Projetos%20Full%20Cycle/Nova%20pasta/catraca-wt-f06/src/routes/organizer.ts#L311-L320) retornam `403` sem dados do evento quando `event.organizer_id !== organizerId`.
- **Saída literal observada**:
  ```text
  --- IT-F06-03 ---
  Capacity reduction status: 409
  DB capacity after rejected reduction: 3
  OrgB GET /organizer/events/:id status: 403
  OrgB POST checkin status: 403
  Participant GET /organizer/events/:id status: 403
  Participant POST checkin status: 403
  DB MULT0002 checked_in after unauthorized attempts: f
  ALL REAL HTTP + POSTGRES VERIFICATIONS PASSED
  ```
  - Corpo HTML das respostas `403` não continha o nome do evento (`Eval F06 Panel MultiPrice`), receita (`350,00`) nem mensagem de check-in (`Entrada liberada`).

---

## 3. Limpeza do Ambiente (`npm run down`)

- **Comando executado**: `npm run down`
- **Saída literal observada** (código `0`):
  ```text
  > catraca@1.0.0 down
  > node scripts/down.mjs

   Container catraca-wt-f06-app-1  Stopping
   Container catraca-wt-f06-app-1  Stopped
   Container catraca-wt-f06-app-1  Removing
   Container catraca-wt-f06-app-1  Removed
   Container catraca-wt-f06-db-1  Stopping
   Container catraca-wt-f06-db-1  Stopped
   Container catraca-wt-f06-db-1  Removing
   Container catraca-wt-f06-db-1  Removed
   Network catraca-wt-f06_default  Removing
   Network catraca-wt-f06_default  Removed
  Catraca stopped.
  ```
  Verificado com `docker ps` que nenhum container `catraca-wt-f06-*` permaneceu em execução e a porta `3000` foi liberada.

---

## 4. Tabela de Rastreabilidade (PRD → Contrato → Evidência)

| Critério do PRD | Item do Contrato | Cobertura em `npm run gates` | Cobertura HTTP + PostgreSQL (`localhost:3000`) | Veredito |
|-----------------|------------------|------------------------------|----------------------------------------------|----------|
| `CA-F06-01` (R10) | `IT-F06-01` | Subteste 13 (`f06.test.ts`) | `POST /organizer/events/:id/checkin` + `tickets.checked_in` | **APROVADO** |
| `CA-F06-02` (R12) | `IT-F06-02` | Subteste 14 (`f06.test.ts`) | `GET /organizer/events/:id` (6 métricas exatas) | **APROVADO** |
| `CF-F06-F01` (F01 → F06, R13) | `IT-F06-03` | Subteste 15 (`f06.test.ts`) | `GET` e `POST .../checkin` como Org B e Participante (`403`) | **APROVADO** |
| `CF-F06-F02` (F02 → F06, R03, R12) | `IT-F06-02`, `IT-F06-03` | Subtestes 14 e 15 (`f06.test.ts`) | Edição de preço (`100,00` → `150,00`) + rejeição redução lotação (`409`) | **APROVADO** |
| `CF-F06-F03` (F03 → F06, R09, R10, R12) | `IT-F06-01`, `IT-F06-02` | Subtestes 13 e 14 (`f06.test.ts`) | Consolidação `vitrine` + `partner` no painel e check-in persistido no DB | **APROVADO** |

---

## Veredito Geral

**APROVADO** — Todos os itens verificáveis do contrato `docs/features/F06-checkin-panel/contract.md` (`IT-F06-01`, `IT-F06-02`, `IT-F06-03`) e todos os 15 testes de `npm run gates` foram aprovados sem falhas, sem alterações no código da feature.
