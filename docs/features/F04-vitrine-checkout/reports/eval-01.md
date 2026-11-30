# Relatório de Avaliação Independente — F04 (`F04-vitrine-checkout`)

- **Feature**: `F04-vitrine-checkout` — Vitrine Pública e Checkout do Participante
- **Data da avaliação**: `2026-11-30`
- **Branch / Commit avaliado**: `feat/F04-vitrine-checkout` (`8bc9bc1fa106bcd0e88bfc2a50702960beef04be`)
- **Ferramenta e modelo**: `Antigravity Subagent (Evaluator) / Gemini 4 Hydrogen`
- **Contrato de referência**: `docs/features/F04-vitrine-checkout/contract.md`
- **Veredito geral final**: **APROVADO**

---

## Veredito por Item do Contrato

| Item | Descrição | Veredito |
|------|-----------|----------|
| `IT-F04-01` | Vitrine exibe apenas publicados e não cancelados (R02) | **APROVADO** |
| `IT-F04-02` | Compra do participante pela vitrine, rótulos e código em "Meus ingressos" (R06, R08, R09) | **APROVADO** |
| `IT-F04-03` | Esgotamento na vitrine e liberação após recusa (R05, R07, R08) | **APROVADO** |
| `IT-F04-04` | Atualização de preço refletida na próxima compra da vitrine (R03) | **APROVADO** |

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
    duration_ms: 691.964258
    type: 'test'
    ...
  # Subtest: seed accounts exist and can login; participant cannot access /organizer
  ok 2 - seed accounts exist and can login; participant cannot access /organizer
    ---
    duration_ms: 121.300578
    type: 'test'
    ...
  # Subtest: partner API key middleware rejects missing or wrong key with 401 unauthorized
  ok 3 - partner API key middleware rejects missing or wrong key with 401 unauthorized
    ---
    duration_ms: 14.327997
    type: 'test'
    ...
  # Subtest: unit: parsePriceToCents accepts valid BRL formats and rejects <= 0 or invalid
  ok 4 - unit: parsePriceToCents accepts valid BRL formats and rejects <= 0 or invalid
    ---
    duration_ms: 393.205686
    type: 'test'
    ...
  # Subtest: unit: parseStartsAt and formatStartsAtForInput handle America/Sao_Paulo and R01 future check
  ok 5 - unit: parseStartsAt and formatStartsAtForInput handle America/Sao_Paulo and R01 future check
    ---
    duration_ms: 17.044201
    type: 'test'
    ...
  # Subtest: IT-F02-01 & IT-F02-02: create draft event, reject past date, manage URL, and explicit publish
  ok 6 - IT-F02-01 & IT-F02-02: create draft event, reject past date, manage URL, and explicit publish
    ---
    duration_ms: 146.41109
    type: 'test'
    ...
  # Subtest: IT-F02-03: capacity reduction below occupied seats is rejected; increase & price change preserve existing ticket prices (R03, R05)
  ok 7 - IT-F02-03: capacity reduction below occupied seats is rejected; increase & price change preserve existing ticket prices (R03, R05)
    ---
    duration_ms: 70.828351
    type: 'test'
    ...
  # Subtest: IT-F02-04: strict organizer isolation (Org B, participant, visitor) without data leak (R13)
  ok 8 - IT-F02-04: strict organizer isolation (Org B, participant, visitor) without data leak (R13)
    ---
    duration_ms: 172.447058
    type: 'test'
    ...
  # Subtest: IT-F03-01: rejects invalid card numbers before inserting ticket and reserves pending immediately
  ok 9 - IT-F03-01: rejects invalid card numbers before inserting ticket and reserves pending immediately
    ---
    duration_ms: 334.559086
    type: 'test'
    ...
  # Subtest: IT-F03-02: real concurrency enforces capacity 5 across 2 rounds of 30 parallel reserveTicket calls
  ok 10 - IT-F03-02: real concurrency enforces capacity 5 across 2 rounds of 30 parallel reserveTicket calls
    ---
    duration_ms: 202.506472
    type: 'test'
    ...
  # Subtest: IT-F03-03: resolveGatewayBehavior delay windows (scale=1) and async gateway status + seat release
  ok 11 - IT-F03-03: resolveGatewayBehavior delay windows (scale=1) and async gateway status + seat release
    ---
    duration_ms: 834.22085
    type: 'test'
    ...
  # Subtest: IT-F03-04: preserves unit_price_cents after price change and guards against cancelled events / non-pending status
  ok 12 - IT-F03-04: preserves unit_price_cents after price change and guards against cancelled events / non-pending status
    ---
    duration_ms: 758.495351
    type: 'test'
    ...
  # Subtest: unit: ticketStatusLabel maps all ticket statuses to Portuguese labels
  ok 13 - unit: ticketStatusLabel maps all ticket statuses to Portuguese labels
    ---
    duration_ms: 507.541408
    type: 'test'
    ...
  # Subtest: IT-F04-01: vitrine shows only published and non-cancelled events
  ok 14 - IT-F04-01: vitrine shows only published and non-cancelled events
    ---
    duration_ms: 204.367672
    type: 'test'
    ...
  # Subtest: IT-F04-02: participant registers, buys via vitrine, sees pendente -> confirmado with code in /my-tickets
  ok 15 - IT-F04-02: participant registers, buys via vitrine, sees pendente -> confirmado with code in /my-tickets
    ---
    duration_ms: 200.801665
    type: 'test'
    ...
  # Subtest: IT-F04-03: sold out event displays Ingressos esgotados, returns 409, and releases seat after decline
  ok 16 - IT-F04-03: sold out event displays Ingressos esgotados, returns 409, and releases seat after decline
    ---
    duration_ms: 776.130718
    type: 'test'
    ...
  # Subtest: IT-F04-04: price update in organizer reflects on vitrine and next purchase while preserving prior ticket price
  ok 17 - IT-F04-04: price update in organizer reflects on vitrine and next purchase while preserving prior ticket price
    ---
    duration_ms: 244.24747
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
  # duration_ms 2248.417452
  ```

---

### 2. Verificação HTTP Real (`npm run up` em `http://localhost:3000`, modo padrão `GATEWAY_DELAY_SCALE=1`)

Ambiente iniciado via `npm run up` (`Catraca is up at http://localhost:3000`).

#### `IT-F04-01` — Vitrine exibe apenas publicados e não cancelados (R02)
- **Veredito**: **APROVADO**
- **Ação executada**: Organizador A (`org-a@catraca.local`) autenticou via `POST /login`, criou `E_draft` (`Evento Rascunho Eval 1796056065701`, `evt_68789a1a2eb66de4`) mantendo em rascunho, criou `E_pub` (`Evento Publicado Eval 1796056065701`, `evt_75862c08b2383eae`, lotação `3`, preço `100,00`) e publicou via `POST /organizer/events/evt_75862c08b2383eae/publish`. Em seguida executou-se `GET /` sem cookies de sessão.
- **Evidência observada**:
  ```text
  IT-F04-01: {"status":200,"draftId":"evt_68789a1a2eb66de4","pubId":"evt_75862c08b2383eae","pubVisible":true,"draftHidden":true,"pubHasPrice":true,"pubCardText":"Evento Publicado Eval 1796056065701 Data e hora: 11/07/2027, 20:00 Local: Auditório Principal Preço: R$ 100,00 Vagas disponíveis: 3 Ver detalhes e comprar"}
  ```
  `GET /` retornou HTTP `200`, exibindo `E_pub` com preço `R$ 100,00` e `Vagas disponíveis: 3`, enquanto `E_draft` não apareceu no HTML.

#### `IT-F04-02` — Compra do participante pela vitrine, rótulos e código em "Meus ingressos" (R06, R08, R09)
- **Veredito**: **APROVADO**
- **Ação executada**: Cadastro de novo participante (`part-eval-1796056065701@catraca.local`) via `POST /register` (`303` -> `/`), compra de `E_pub` via `POST /events/evt_75862c08b2383eae/buy` com `cardNumber=4000000000000001`, consulta imediata a `GET /my-tickets` e nova consulta após `5300ms`.
- **Evidência observada**:
  ```text
  IT-F04-02: {"partEmail":"part-eval-1796056065701@catraca.local","buyRedirectStatus":303,"buyRedirectLocation":"/my-tickets","buyElapsedMs":7,"immStatus":"pendente","ticket1Code":"MM8L28KD","codeLength":8,"afterStatus":"confirmado"}
  ```
  O `POST /events/:id/buy` respondeu em `7ms` (`< 1s`) com redirecionamento `303` para `/my-tickets`. Imediatamente em `/my-tickets`, o ingresso apareceu com rótulo `pendente` e código de 8 caracteres `MM8L28KD`; após 5,3s, `/my-tickets` exibiu rótulo `confirmado` com o mesmo código `MM8L28KD`.

#### `IT-F04-03` — Esgotamento na vitrine e liberação após recusa (R05, R07, R08)
- **Veredito**: **APROVADO**
- **Ação executada**: Após nova compra confirmada para reduzir `E_pub` a exatamente 1 vaga restante (`NVX6676Z`), o participante comprou a última vaga com cartão `4000000000000002` (recusa em 2–5s). Enquanto pendente, consultaram-se `GET /`, `GET /events/:id` e tentou-se nova compra `POST /events/:id/buy`. Após `5300ms`, consultaram-se novamente `GET /` e `GET /my-tickets`.
- **Evidência observada**:
  ```text
  IT-F04-03: {"card1Seat":"Evento Publicado Eval 1796056065701 Data e hora: 11/07/2027, 20:00 Local: Auditório Principal Preço: R$ 100,00 Vagas disponíveis: 1 Ver detalhes e comprar","cardSoldOut":"Evento Publicado Eval 1796056065701 Data e hora: 11/07/2027, 20:00 Local: Auditório Principal Preço: R$ 100,00 Vagas disponíveis: Ingressos esgotados Ver detalhes","detailHasSoldOut":true,"buyAttempt409Status":409,"buyAttempt409HasSoldOut":true,"cardAfterDecline":"Evento Publicado Eval 1796056065701 Data e hora: 11/07/2027, 20:00 Local: Auditório Principal Preço: R$ 100,00 Vagas disponíveis: 1 Ver detalhes e comprar","ticketsInMyTickets":[{"price":"R$ 100,00","status":"recusado","code":"THQB6UAE"},{"price":"R$ 100,00","status":"confirmado","code":"NVX6676Z"},{"price":"R$ 100,00","status":"confirmado","code":"MM8L28KD"}]}
  ```
  Enquanto pendente, a vitrine (`GET /`) e o detalhe (`GET /events/:id`) exibiram `Ingressos esgotados` e a tentativa de compra via `POST /events/:id/buy` retornou HTTP `409` com `Ingressos esgotados`. Após a recusa do gateway, a vaga retornou na vitrine (`Vagas disponíveis: 1`) e o ingresso `THQB6UAE` apareceu como `recusado` em `/my-tickets`.

#### `IT-F04-04` — Atualização de preço refletida na próxima compra da vitrine (R03)
- **Veredito**: **APROVADO**
- **Ação executada**: Organizador A alterou o preço de `E_pub` para `150,00` via `POST /organizer/events/evt_75862c08b2383eae/edit`, verificou-se `GET /`, o participante comprou mais 1 ingresso (`4000000000000001`), aguardou-se `5300ms` e consultaram-se `GET /my-tickets` e a tabela `tickets` no PostgreSQL.
- **Evidência observada**:
  ```text
  IT-F04-04: {"cardNewPrice":"Evento Publicado Eval 1796056065701 Data e hora: 11/07/2027, 20:00 Local: Auditório Principal Preço: R$ 150,00 Vagas disponíveis: 1 Ver detalhes e comprar","buy4Status":303,"finalRows":[{"price":"R$ 150,00","status":"confirmado","code":"96UQ2VVH"},{"price":"R$ 100,00","status":"recusado","code":"THQB6UAE"},{"price":"R$ 100,00","status":"confirmado","code":"NVX6676Z"},{"price":"R$ 100,00","status":"confirmado","code":"MM8L28KD"}]}
  ```
  Consulta direta ao PostgreSQL (`SELECT code, status, unit_price_cents FROM tickets WHERE event_id = 'evt_75862c08b2383eae' ORDER BY created_at;`):
  ```text
     code   |  status   | unit_price_cents 
  ----------+-----------+------------------
   MM8L28KD | confirmed |            10000
   NVX6676Z | confirmed |            10000
   THQB6UAE | declined  |            10000
   96UQ2VVH | confirmed |            15000
  (4 rows)
  ```
  A vitrine passou a exibir `Preço: R$ 150,00`, o novo ingresso (`96UQ2VVH`) foi gravado com `unit_price_cents = 15000` (`R$ 150,00`), e os ingressos anteriores mantiveram `unit_price_cents = 10000` (`R$ 100,00`).

---

## Limpeza Pós-Avaliação

- Executado `npm run down` na raiz do worktree `catraca-wt-f04`, encerrando e removendo containers e rede, liberando a porta `3000`.
- Nenhum arquivo de código-fonte foi modificado.

---

## Tabela de Rastreabilidade PRD → Contrato Confirmada

| Critério do PRD | Itens do Contrato | Status |
|-----------------|-------------------|--------|
| `CA-F04-01` (R02) | `IT-F04-01` | **Confirmado (APROVADO)** |
| `CA-F04-02` (R06, R08, R09) | `IT-F04-02` | **Confirmado (APROVADO)** |
| `CA-F04-03` (R07) | `IT-F04-03` | **Confirmado (APROVADO)** |
| `CF-F04-F01` (F01 → F04) | `IT-F04-02` | **Confirmado (APROVADO)** |
| `CF-F04-F02` (F02 → F04, R02, R03) | `IT-F04-01`, `IT-F04-04` | **Confirmado (APROVADO)** |
| `CF-F04-F03` (F03 → F04, R05, R06, R08) | `IT-F04-02`, `IT-F04-03` | **Confirmado (APROVADO)** |

---

## Veredito Geral Final

**APROVADO** — Todos os itens verificáveis do contrato (`IT-F04-01` a `IT-F04-04`) e os critérios correspondentes do PRD (`CA-F04-01` a `CA-F04-03`, `CF-F04-F01` a `CF-F04-F03`) foram validados com sucesso via `npm run gates` (17/17 testes passando) e chamadas HTTP reais sobre o commit `8bc9bc1fa106bcd0e88bfc2a50702960beef04be`, sem alterações em código.
