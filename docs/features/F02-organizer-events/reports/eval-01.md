# Relatório de Avaliação Independente — F02 (`F02-organizer-events`)

- **Feature**: `F02-organizer-events` — Gestão de Eventos do Organizador
- **Data da avaliação**: `2026-11-30`
- **Branch / Commit avaliado**: `feat/F02-organizer-events` (`e29a80311a063dcb487e3b2a6bece4baab027fab`)
- **Ferramenta e modelo**: `Antigravity Subagent (Evaluator) / Gemini 4 Hydrogen`
- **Contrato de referência**: `docs/features/F02-organizer-events/contract.md`
- **Veredito geral final**: **APROVADO**

---

## Veredito por Item do Contrato

| Item | Descrição | Veredito |
|------|-----------|----------|
| `IT-F02-01` | Criação em rascunho e validação de data futura (R01, R02) | **APROVADO** |
| `IT-F02-02` | Publicação explícita e página de gestão própria (R02, R04) | **APROVADO** |
| `IT-F02-03` | Guarda de redução de lotação e alteração de preço (R03, R05) | **APROVADO** |
| `IT-F02-04` | Isolamento estrito de organizador e perfil (R13) | **APROVADO** |

---

## Gates Automatizados (`npm run gates`)

- **Comando executado**:
  ```powershell
  cd "c:\Users\Felipe Fonseca\Documents\01. primeiro_projeto\Projetos Full Cycle\Nova pasta\catraca-wt-f02"; npm run gates
  ```
- **Saída observada** (código `0`):
  ```text
  > catraca@1.0.0 gates
  > node scripts/gates.mjs
  ...
  # tests 8
  # suites 0
  # pass 8
  # fail 0
  # cancelled 0
  # skipped 0
  # todo 0
  # duration_ms 1359.507924
  ```
- **Subtestes executados (`npx tsc --noEmit && node --test dist/tests/*.test.js`)**:
  ```text
  TAP version 13
  ok 1 - health endpoint returns ok
  ok 2 - seed accounts exist and can login; participant cannot access /organizer
  ok 3 - partner API key middleware rejects missing or wrong key with 401 unauthorized
  ok 4 - unit: parsePriceToCents accepts valid BRL formats and rejects <= 0 or invalid
  ok 5 - unit: parseStartsAt and formatStartsAtForInput handle America/Sao_Paulo and R01 future check
  ok 6 - IT-F02-01 & IT-F02-02: create draft event, reject past date, manage URL, and explicit publish
  ok 7 - IT-F02-03: capacity reduction below occupied seats is rejected; increase & price change preserve existing ticket prices (R03, R05)
  ok 8 - IT-F02-04: strict organizer isolation (Org B, participant, visitor) without data leak (R13)
  1..8
  ```

---

## Evidências Literais em Ambiente Vivo (`npm run up` → `http://localhost:3000`)

Ambiente iniciado via `npm run up` (código `0`):
```text
Container catraca-wt-f02-db-1  Healthy
Container catraca-wt-f02-app-1  Healthy
Catraca is up at http://localhost:3000
```

### `IT-F02-01` — Criação em rascunho e validação de data futura (R01, R02)
- **Veredito**: **APROVADO**
- **Ações executadas via HTTP (`fetch` contra `http://localhost:3000`) e PostgreSQL (`psql`)**:
  1. `GET http://localhost:3000/health` e login `POST /login` com `org-a@catraca.local` / `OrganizadorA123!`.
  2. `GET /organizer` e `GET /organizer/events/new`.
  3. Tentativa de criação com data de ontem (`startsAt=2026-11-29T13:19`, `capacity=2`, `price=100,00`) via `POST /organizer/events` e checagem de persistência no PostgreSQL.
  4. Criação de evento com data futura (`startsAt=2026-12-07T13:19`, `name=Show Eval F02 Secreto`, `location=Rua Eval 999 Confidencial`, `capacity=2`, `price=100,00`) via `POST /organizer/events`.
  5. Acesso a `GET /organizer/events/evt_9eaa33a3380edc2a`, consulta direta na tabela `events` e chamada a `listPublishedEvents()` em `dist/services/events.js`.
- **Respostas e saídas observadas**:
  ```text
  [HEALTH] HTTP 200 {"status":"ok"}
  [LOGIN org-a@catraca.local] HTTP 303 Location=/organizer Cookie=catraca_sid=ses_e377f4e541e240b5
  [ORG-A GET /organizer] HTTP 200 hasNewLink=true
  [ORG-A GET /organizer/events/new] HTTP 200
  [IT-F02-01 PAST] startsAt=2026-11-29T13:19 HTTP 400 error="Data e hora do evento devem ser válidas e estritamente no futuro." dbCount=0
  [IT-F02-01 CREATE] startsAt=2026-12-07T13:19 HTTP 303 Location=/organizer/events/evt_9eaa33a3380edc2a eventId=evt_9eaa33a3380edc2a
  [IT-F02-01 MANAGE DRAFT] HTTP 200 hasRascunho=true hasPublishBtn=true
  ```
  Consulta PostgreSQL (`events`):
  ```text
  id          | organizer_id |         name          | capacity | price_cents | status 
  ----------------------+--------------+-----------------------+----------+-------------+--------
   evt_9eaa33a3380edc2a | usr_org_a    | Show Eval F02 Secreto |        2 |       10000 | draft
  (1 row)
  ```
  Verificação de `listPublishedEvents()` antes da publicação:
  ```text
  [listPublishedEvents BEFORE PUBLISH] COUNT=0 HAS=false
  ```

### `IT-F02-02` — Publicação explícita e página de gestão própria (R02, R04)
- **Veredito**: **APROVADO**
- **Ações executadas**:
  1. Submissão de `POST /organizer/events/evt_9eaa33a3380edc2a/publish` autenticado como Organizador A.
  2. Acesso a `GET /organizer/events/evt_9eaa33a3380edc2a` após publicação.
  3. Consulta à tabela `events` no PostgreSQL e verificação de `listPublishedEvents()`.
- **Respostas e saídas observadas**:
  ```text
  [IT-F02-02 PUBLISH] HTTP 303 Location=/organizer/events/evt_9eaa33a3380edc2a
  [IT-F02-02 MANAGE PUBLISHED] HTTP 200 hasPublicado=true hasPublishBtn=false
  ```
  Consulta PostgreSQL (`events`):
  ```text
  id          |         name          | capacity | price_cents |  status   
  ----------------------+-----------------------+----------+-------------+-----------
   evt_9eaa33a3380edc2a | Show Eval F02 Secreto |        2 |       10000 | published
  (1 row)
  ```
  Verificação de `listPublishedEvents()` após publicação:
  ```text
  [listPublishedEvents AFTER PUBLISH] COUNT=1 HAS=true
  ```

### `IT-F02-03` — Guarda de redução de lotação e alteração de preço (R03, R05)
- **Veredito**: **APROVADO**
- **Ações executadas**:
  1. Inserção direta no PostgreSQL de 2 ingressos vinculados ao evento `evt_9eaa33a3380edc2a` (`tkt_eval_1` com `status = 'confirmed'`, `unit_price_cents = 10000`; `tkt_eval_2` com `status = 'pending'`, `unit_price_cents = 10000`).
  2. Tentativa de redução de lotação para `1` via `POST /organizer/events/evt_9eaa33a3380edc2a/edit`.
  3. Edição para `capacity = 3` e `price = 150,00` via `POST /organizer/events/evt_9eaa33a3380edc2a/edit`.
  4. Verificação no PostgreSQL das tabelas `events` e `tickets`.
- **Respostas e saídas observadas**:
  ```text
  [IT-F02-03 REDUCE TO 1] HTTP 409 error="Não é possível reduzir a lotação para 1: já existem 2 vaga(s) ocupada(s)."
  [DB AFTER REJECTED REDUCE]
  id          | capacity | price_cents 
  ----------------------+----------+-------------
   evt_9eaa33a3380edc2a |        2 |       10000
  (1 row)
  [IT-F02-03 EDIT TO cap=3 price=150,00] HTTP 303 Location=/organizer/events/evt_9eaa33a3380edc2a
  [DB AFTER VALID EDIT - EVENT]
  id          | capacity | price_cents 
  ----------------------+----------+-------------
   evt_9eaa33a3380edc2a |        3 |       15000
  (1 row)
  [DB AFTER VALID EDIT - TICKETS]
  id     |   code   |  status   | unit_price_cents 
  ------------+----------+-----------+------------------
   tkt_eval_1 | EVAL0001 | confirmed |            10000
   tkt_eval_2 | EVAL0002 | pending   |            10000
  (2 rows)
  ```
- **Nota complementar**: O teste automatizado `IT-F02-03` em `src/tests/f02.test.ts` também confirma que ingressos `declined` não são contabilizados como vaga ocupada e que eventos com `status = 'cancelled'` rejeitam edição (R11).

### `IT-F02-04` — Isolamento estrito de organizador e perfil (R13)
- **Veredito**: **APROVADO**
- **Ações executadas**:
  1. Autenticado como Organizador B (`org-b@catraca.local`): `GET /organizer`, `GET /organizer/events/evt_9eaa33a3380edc2a`, `POST /organizer/events/evt_9eaa33a3380edc2a/edit`.
  2. Autenticado como Participante (`participante@catraca.local`): `GET /organizer`, `GET /organizer/events/evt_9eaa33a3380edc2a`, `POST /organizer/events/evt_9eaa33a380edc2a/edit`.
  3. Como Visitante não autenticado (sem cookie): `GET /organizer`, `GET /organizer/events/evt_9eaa33a380edc2a`, `POST /organizer/events/evt_9eaa33a380edc2a/edit`.
  4. Verificação de ausência de vazamento dos tokens `["Show Eval F02 Secreto", "Rua Eval 999 Confidencial", "evt_9eaa33a3380edc2a", "150,00", "100,00", "EVAL0001", "EVAL0002"]` no corpo das respostas.
- **Respostas observadas**:
  ```text
  [LOGIN org-b@catraca.local] HTTP 303 Location=/organizer Cookie=catraca_sid=ses_7d56e4eec25b95f9
  [LOGIN participante@catraca.local] HTTP 303 Location=/ Cookie=catraca_sid=ses_3c8b096ed86c15ff
  [IT-F02-04 ORG-B GET /organizer] HTTP 200 leaks=[]
  [IT-F02-04 ORG-B GET /organizer/events/:id] HTTP 403 leaks=[] snippet=Acesso negado a este evento.
  [IT-F02-04 ORG-B POST /edit] HTTP 403 leaks=[]
  [IT-F02-04 PARTICIPANT] GET /organizer=403 leaks=[] | GET /:id=403 leaks=[] | POST /edit=403
  [IT-F02-04 VISITOR] GET /organizer=303 Loc=/login | GET /:id=303 Loc=/login body="See Other. Redirecting to /login" | POST /edit=303 Loc=/login
  ```

---

## Limpeza Pós-Avaliação

- Comando executado: `npm run down` (código `0`).
- Saída observada:
  ```text
  Container catraca-wt-f02-app-1  Removed
  Container catraca-wt-f02-db-1  Removed
  Network catraca-wt-f02_default  Removed
  Catraca stopped.
  ```
- Verificado `docker ps --filter "name=catraca"`: nenhum container de `catraca-wt-f02` ativo.
- Verificado `git status -s` antes da criação deste relatório: nenhum arquivo de código alterado.

---

## Tabela de Rastreabilidade PRD → Contrato

| Critério do PRD | Itens do Contrato | Status |
|-----------------|-------------------|--------|
| `CA-F02-01` (R01) | `IT-F02-01` | **Confirmado (APROVADO)** |
| `CA-F02-02` (R02) | `IT-F02-01`, `IT-F02-02` | **Confirmado (APROVADO)** |
| `CA-F02-03` (R04) | `IT-F02-01`, `IT-F02-02` | **Confirmado (APROVADO)** |
| `CA-F02-04` (R03, R05) | `IT-F02-03` | **Confirmado (APROVADO)** |
| `CA-F02-05` (R13) | `IT-F02-04` | **Confirmado (APROVADO)** |
| `CF-F02-F01` (F01 → F02, R13) | `IT-F02-04` | **Confirmado (APROVADO)** |

---

## Veredito Geral Final

**APROVADO** — Todos os itens verificáveis do contrato (`IT-F02-01` a `IT-F02-04`), gates automatizados (`8/8` testes passando) e critérios do PRD (`CA-F02-01` a `CA-F02-05` e `CF-F02-F01`) foram validados em execução real contra o commit `e29a80311a063dcb487e3b2a6bece4baab027fab`, sem alterações em arquivos de código.
