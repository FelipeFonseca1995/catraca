# PRD — Catraca MVP

## 1. Visão Geral do Produto
A **Catraca** é uma plataforma de venda de ingressos para eventos pequenos (shows em bar, workshops, meetups) com operação via interface web (vitrine pública, área do participante e área do organizador) e integração externa via API de Parceiros.

O foco deste MVP é garantir **consistência transacional entre todas as features**: concorrência sob pico de vendas (R07), estado assíncrono do gateway de pagamento (R06, R08), cancelamento irreversível imune a callbacks tardios (R11), cálculo exato de receita e painel (R03, R12), check-in por ordem de precedência (R10) e isolamento de acesso por perfil e posse (R13).

## 2. Atores
- **Visitante**: usuário não autenticado; visualiza apenas eventos publicados e não cancelados na vitrine.
- **Participante**: cria conta (nome, e-mail, senha), entra, sai, compra ingressos na vitrine (1 por compra) e consulta seus ingressos em "Meus ingressos".
- **Organizador**: contas pré-carregadas via seed (Organizador A e Organizador B); cria, edita, publica, cancela eventos, realiza check-in e acompanha o painel dos seus próprios eventos.
- **Parceiro**: sistema externo autenticado via cabeçalho `X-Api-Key` que consulta eventos e ingressos e realiza compras via contrato fixo da API de Parceiros.

## 3. Divisão em Features, Consumes e Provides

### F01 — Infraestrutura, Schema, Seed e Autenticação (`F01-core-auth`)
- **Provides**:
  - Harness Docker Compose (`up`, `down`, `gates`) com Node.js 22 + TypeScript + PostgreSQL 16.
  - Migrações idempotentes do banco (`users`, `events`, `tickets`, `sessions`).
  - Seed idempotente criando Organizador A, Organizador B e Participante padrão.
  - Autenticação web via cookie de sessão (`POST /register`, `POST /login`, `POST /logout`) e middlewares `requireOrganizer`, `requireParticipant`.
  - Middleware de autenticação da API de Parceiros (`requirePartnerApiKey` validando `X-Api-Key` e retornando `401 {"error":"unauthorized"}`).
- **Consumes**: Nenhuma (feature fundacional).

### F02 — Gestão de Eventos do Organizador (`F02-organizer-events`)
- **Provides**:
  - Área do organizador (`GET /organizer`, `GET/POST /organizer/events/new`, `GET /organizer/events/:id`, `POST /organizer/events/:id/edit`, `POST /organizer/events/:id/publish`).
  - Validação de criação/edição: nome, data/hora futura (`startsAt`), local, lotação inteira >= 1, preço > 0 em reais/centavos (R01).
  - Ciclo rascunho (`draft`) -> publicado (`published`) (R02).
  - Regra de redução de lotação impedida abaixo das vagas ocupadas e alteração de preço valendo apenas para compras futuras (R03, R05).
  - Isolamento de posse e perfil na área do organizador (R04, R13).
  - Repositório/consulta de eventos publicados e não cancelados para vitrine e API de parceiros.
- **Consumes**: `F01-core-auth` (schema `users`/`events`/`tickets`, middlewares de sessão e organizador, contas seed).

### F03 — Motor de Reserva Atômica e Gateway Simulado (`F03-reservation-gateway`)
- **Provides**:
  - Serviço transacional `reserveTicket` com lock pessimista `SELECT ... FOR UPDATE` na linha do evento em PostgreSQL (R05, R06, R07).
  - Cálculo oficial de `occupiedSeats` (`pending + confirmed`) e `availableSeats` (`0` se cancelado, senão `capacity - occupiedSeats`) (R05).
  - Geração de código único de ingresso de 8 caracteres alfanuméricos maiúsculos (R09) e gravação do preço vigente (`unit_price_cents`) no ato da compra (R03, R12).
  - Gateway de pagamento simulado assíncrono (`0001` aprovado 2–5s, `0002` recusado 2–5s, `0003` aprovado 30–40s, `0004` recusado 30–40s, demais finais recusado 2–5s) com transição segura `pending` -> `confirmed` / `declined` apenas se o ingresso ainda estiver `pending` e o evento não estiver cancelado (R08, R11).
- **Consumes**: `F01-core-auth` (pool PostgreSQL, schema `events`/`tickets`, configuração de `GATEWAY_DELAY_SCALE`).

### F04 — Vitrine Pública e Checkout do Participante (`F04-vitrine-checkout`)
- **Provides**:
  - Vitrine pública (`GET /` e `GET /events/:id`) listando apenas eventos publicados e não cancelados com vagas disponíveis (R02, R05).
  - Exibição de `Ingressos esgotados` quando `availableSeats <= 0` ou na tentativa sem vaga (R07).
  - Compra pela vitrine (`POST /events/:id/buy`) para participante autenticado, validando cartão de 16 dígitos antes de criar ingresso, respondendo sem esperar o gateway (R06, R08).
  - Página "Meus ingressos" (`GET /my-tickets`) exibindo evento, rótulo de status (`pendente`, `confirmado`, `recusado`, `cancelado`, `estornado`) e código único (R09).
- **Consumes**:
  - `F01-core-auth` (cadastro/login/sessão de participante e `requireParticipant`).
  - `F02-organizer-events` (eventos publicados e não cancelados, preço vigente e lotação).
  - `F03-reservation-gateway` (`reserveTicket`, `getEventAvailability` e disparo assíncrono do gateway).

### F05 — API de Parceiros (`F05-partner-api`)
- **Provides**:
  - `GET /api/partner/events` retornando eventos publicados e não cancelados com `id`, `name`, `startsAt`, `priceCents`, `availableSeats` (R02, R05).
  - `POST /api/partner/events/:eventId/purchases` com validação estrita em ordem: `401 unauthorized` -> `422 invalid_request` -> `404 event_not_available` -> `409 sold_out` -> `202` `{ ticketId, code, status: "pending" }` (R02, R05, R06, R07, R08).
  - `GET /api/partner/tickets/:ticketId` retornando `404 ticket_not_found` ou `200` com `{ ticketId, code, eventId, status, checkedIn }` para compras de qualquer canal (R08, R09).
- **Consumes**:
  - `F01-core-auth` (`requirePartnerApiKey` com cabeçalho `X-Api-Key`).
  - `F02-organizer-events` (eventos publicados e não cancelados, preço vigente).
  - `F03-reservation-gateway` (`reserveTicket`, `getEventAvailability` e gateway assíncrono).

### F06 — Check-in e Painel do Evento (`F06-checkin-panel`)
- **Provides**:
  - Fluxo de check-in na página de gestão (`/organizer/events/:id/checkin`) seguindo estritamente a ordem de precedência da regra R10 (`Ingresso inválido para este evento`, `Evento cancelado`, `Ingresso não confirmado`, `Ingresso já utilizado`, `Entrada liberada`).
  - Painel do evento na página de gestão (`/organizer/events/:id`) consolidando compras da vitrine e da API: `Confirmados`, `Pendentes`, `Check-ins`, `Vagas disponíveis`, `Receita` (soma do preço pago por cada `confirmed`) e `Estornados` (R03, R05, R12).
- **Consumes**:
  - `F01-core-auth` (`requireOrganizer`, conexão DB).
  - `F02-organizer-events` (página de gestão `/organizer/events/:id` e proteção de posse R13).
  - `F03-reservation-gateway` (ingressos criados com `unit_price_cents` e atualizados pelo gateway).

### F07 — Cancelamento Irreversível de Eventos (`F07-event-cancellation`)
- **Provides**:
  - Ação de cancelamento na página de gestão (`POST /organizer/events/:id/cancel`), irreversível (R11).
  - Transição atômica em <10 segundos de todos os ingressos `confirmed` -> `refunded` (`estornado`) e `pending` -> `cancelled` (`cancelado`) (R11).
  - Bloqueio definitivo de edição e republicação do evento cancelado (R11).
  - Garantia integrada pós-cancelamento em Vitrine, API de Parceiros, Gateway tardio, Check-in e Painel (R02, R05, R10, R11, R12).
- **Consumes**:
  - `F01-core-auth` (`requireOrganizer`, DB).
  - `F02-organizer-events` (estado e edição/publicação de eventos).
  - `F03-reservation-gateway` (imunidade a callback tardio do gateway em ingressos não mais `pending`).
  - `F04-vitrine-checkout` (remoção da vitrine e rótulos `cancelado`/`estornado` em "Meus ingressos").
  - `F05-partner-api` (remoção de `/api/partner/events`, `404 event_not_available` na compra e status `refunded`/`cancelled` na consulta).
  - `F06-checkin-panel` (mensagem `Evento cancelado` no check-in e painel com `Confirmados 0`, `Pendentes 0`, `Vagas disponíveis 0`, `Receita R$ 0,00`, `Estornados N`).

## 4. Grafo de Dependências e Waves

```mermaid
flowchart TD
    F01["F01-core-auth (Wave 1)"]
    F02["F02-organizer-events (Wave 2 - Paralela)"]
    F03["F03-reservation-gateway (Wave 2 - Paralela)"]
    F04["F04-vitrine-checkout (Wave 3 - Paralela)"]
    F05["F05-partner-api (Wave 3 - Paralela)"]
    F06["F06-checkin-panel (Wave 3 - Paralela)"]
    F07["F07-event-cancellation (Wave 4)"]

    F01 --> F02
    F01 --> F03
    F01 --> F04
    F02 --> F04
    F03 --> F04
    F01 --> F05
    F02 --> F05
    F03 --> F05
    F01 --> F06
    F02 --> F06
    F03 --> F06
    F01 --> F07
    F02 --> F07
    F03 --> F07
    F04 --> F07
    F05 --> F07
    F06 --> F07
```

| Wave | Features | Modo de Execução | Critério de Avanço |
|------|----------|------------------|--------------------|
| Wave 1 | `F01-core-auth` | Sequencial na base | Harness sobe/derruba, seed idempotente, gates passam e relatório F01 aprovado |
| Wave 2 | `F02-organizer-events`, `F03-reservation-gateway` | **Paralela (branches + worktrees + PRs)** | Ambas avaliadas independentemente e mergeadas na `main` via PRs |
| Wave 3 | `F04-vitrine-checkout`, `F05-partner-api`, `F06-checkin-panel` | **Paralela (branches + worktrees + PRs)** | Todas avaliadas independentemente e mergeadas na `main` via PRs |
| Wave 4 | `F07-event-cancellation` | Sequencial (integração final) | Avaliada independentemente, mergeada via PR e fluxo completo 1–18 aprovado na `main` |

## 5. Critérios de Aceite por Feature e Rastreabilidade (R01–R13)

### F01 — Infraestrutura, Schema, Seed e Autenticação
- **CA-F01-01**: Comando `up` sobe aplicação e PostgreSQL a partir de clone limpo com migrações e seed aplicadas sem intervenção manual; `down` encerra containers e portas; subir novamente funciona sem erro.
- **CA-F01-02**: Seed cria idempotentemente Organizador A, Organizador B e Participante; todos autenticam via UI.
- **CA-F01-03**: Participante consegue se cadastrar (nome, e-mail, senha), entrar e sair.
- **CA-F01-04**: Middleware de organizador bloqueia visitante e participante (`401`/`403`/redirect sem dados de organizador) (**R13**).
- **CA-F01-05**: Middleware de API de parceiros rejeita ausência ou chave inválida com HTTP `401` e `{"error":"unauthorized"}`.

### F02 — Gestão de Eventos do Organizador
- **CA-F02-01**: Criação e edição exigem nome, data/hora futura (`startsAt > now`), local, lotação >= 1 e preço > 0; datas no passado são rejeitadas (**R01**).
- **CA-F02-02**: Evento nasce como rascunho (`draft`) e só muda para publicado (`published`) mediante ação explícita do organizador (**R02**).
- **CA-F02-03**: Cada evento possui URL própria `/organizer/events/:id` onde o organizador edita e publica (**R04**).
- **CA-F02-04**: Reduzir lotação abaixo das vagas ocupadas (`pending + confirmed`) é rejeitado; aumentar é aceito (**R03, R05**).
- **CA-F02-05**: Organizador A não visualiza nem acessa (lista ou URL direta) eventos do Organizador B, sem vazar nome, números ou ingressos (**R13**).
- **CF-F02-F01 (Cross-Feature F01 → F02)**: Organizadores criados pela seed de `F01` autenticam e isolam seus eventos em `F02`, e participantes autenticados em `F01` são bloqueados de `/organizer` e `/organizer/events/:id` (**R13**).

### F03 — Motor de Reserva Atômica e Gateway Simulado
- **CA-F03-01**: `reserveTicket` cria ingresso `pending` ocupando vaga imediatamente sem aguardar o gateway e gera código único (**R05, R06, R09**).
- **CA-F03-02**: Compras simultâneas acima da lotação respeitam rigorosamente o limite usando lock `FOR UPDATE`: em eventos de lotação 5 com 30 requisições paralelas, exatamente 5 reservam e 25 retornam esgotado (**R07**).
- **CA-F03-03**: Cartão fora de 16 dígitos é rejeitado antes de criar ingresso; no gateway simulado, finais `0001`/`0002` respondem em 2–5s e `0003`/`0004` em 30–40s, convertendo `pending` em `confirmed` ou `declined` e liberando vaga quando recusado (**R05, R08**).
- **CA-F03-04**: O ingresso persiste `unit_price_cents` vigente no momento da criação, imune a alterações posteriores de preço no evento (**R03, R12**).
- **CF-F03-F01 (Cross-Feature F01 → F03)**: O motor transacional de `F03` utiliza o schema `events`/`tickets` e o pool PostgreSQL de `F01` sem erro de integridade ou deadlock sob rajada concorrente (**R07**).

### F04 — Vitrine Pública e Checkout do Participante
- **CA-F04-01**: A vitrine pública (`/`) exibe apenas eventos publicados e não cancelados (**R02**).
- **CA-F04-02**: Participante autenticado compra 1 ingresso na vitrine; a página responde imediatamente com ingresso `pendente` em "Meus ingressos" e, após aprovação do cartão `0001` (2–5s), recarregar mostra `confirmado` e o código único (**R06, R08, R09**).
- **CA-F04-03**: Quando `availableSeats === 0`, a vitrine exibe `Ingressos esgotados` e impede nova compra (**R07**).
- **CF-F04-F01 (Cross-Feature F01 → F04)**: Participante recém-cadastrado ou da seed (`F01`) consegue comprar na vitrine (`F04`) e consultar apenas os próprios ingressos em `/my-tickets`.
- **CF-F04-F02 (Cross-Feature F02 → F04)**: Evento criado em `draft` em `F02` não aparece na vitrine (`F04`); após publicação em `F02`, passa a aparecer com preço e vagas corretas; alteração de preço em `F02` reflete imediatamente na próxima compra em `F04` (**R02, R03**).
- **CF-F04-F03 (Cross-Feature F03 → F04)**: Reserva criada pela vitrine (`F04`) via `reserveTicket` (`F03`) reduz as vagas disponíveis em tempo real, libera vaga se recusada (`0002`/`0004`) e atualiza o rótulo em `/my-tickets` para `confirmado` ou `recusado` (**R05, R06, R08**).

### F05 — API de Parceiros
- **CA-F05-01**: `GET /api/partner/events` retorna `200` com lista de eventos publicados e não cancelados (`id`, `name`, `startsAt`, `priceCents`, `availableSeats`) (**R02, R05**).
- **CA-F05-02**: `POST /api/partner/events/:eventId/purchases` aplica a ordem `401 unauthorized` -> `422 invalid_request` -> `404 event_not_available` -> `409 sold_out` -> `202 { ticketId, code, status: "pending" }` (**R02, R06, R07**).
- **CA-F05-03**: `GET /api/partner/tickets/:ticketId` retorna `404 ticket_not_found` para inexistente ou `200` com `{ ticketId, code, eventId, status, checkedIn }` inclusive para ingressos vendidos na vitrine (**R08, R09**).
- **CF-F05-F01 (Cross-Feature F01 → F05)**: As 3 rotas da API exigem `X-Api-Key` validada por `F01`, retornando `401 {"error":"unauthorized"}` quando ausente ou inválida.
- **CF-F05-F02 (Cross-Feature F02 → F05)**: Evento `draft` criado em `F02` fica oculto em `GET /api/partner/events` e rejeita `POST .../purchases` com `404 event_not_available`; após publicação em `F02`, aparece com `availableSeats` e `priceCents` exatos (**R02**).
- **CF-F05-F03 (Cross-Feature F03 → F05)**: Rajada de 30 compras simultâneas via API (`F05`) contra evento de lotação 5 aciona o lock de `F03` resultando em exatamente 5 `202` e 25 `409 sold_out`; compra `0004` ocupa vaga enquanto `pending` e libera após recusa (30–40s) (**R05, R07, R08**).

### F06 — Check-in e Painel do Evento
- **CA-F06-01**: Check-in em `/organizer/events/:id` avalia a lista de R10 na ordem exata: (1) `Ingresso inválido para este evento`, (2) `Evento cancelado`, (3) `Ingresso não confirmado`, (4) `Ingresso já utilizado`, (5) `Entrada liberada` (**R10**).
- **CA-F06-02**: Painel exibe `Confirmados`, `Pendentes`, `Check-ins`, `Vagas disponíveis`, `Receita` e `Estornados` com valores exatos (**R12**).
- **CF-F06-F01 (Cross-Feature F01 → F06)**: Apenas o organizador autenticado (`F01`) acessa o painel e submete check-in (**R13**).
- **CF-F06-F02 (Cross-Feature F02 → F06)**: Tentativa de editar lotação em `F02` para valor menor que `Confirmados + Pendentes` exibidos em `F06` é rejeitada; aumento de preço em `F02` soma corretamente ingressos antigos e novos na `Receita` de `F06` (**R03, R12**).
- **CF-F06-F03 (Cross-Feature F03 → F06)**: Ingressos comprados pela vitrine (`F04`) e pela API de Parceiros (`F05`) via `F03` são contabilizados no painel de `F06` e validados no check-in de `F06`, respeitando `checkedIn` na consulta `GET /api/partner/tickets/:id` (**R09, R10, R12**).

### F07 — Cancelamento Irreversível de Eventos
- **CA-F07-01**: Cancelamento na página de gestão é irreversível e impede qualquer edição ou republicação posterior (**R11**).
- **CA-F07-02**: Em até 10 segundos após cancelar, todos os ingressos `confirmed` viram `refunded` (`estornado`) e os `pending` viram `cancelled` (`cancelado`) (**R11**).
- **CF-F07-F01 (Cross-Feature F01 → F07)**: Somente o organizador dono do evento (`F01`) pode cancelar o evento (**R13**).
- **CF-F07-F02 (Cross-Feature F02 → F07)**: Evento cancelado em `F07` bloqueia endpoints e formulários de edição e publicação de `F02` (**R11**).
- **CF-F07-F03 (Cross-Feature F03 → F07)**: Resposta tardia do gateway (ex.: cartão `0003` após 30–40s) chegando depois do cancelamento em `F07` não altera o ingresso já marcado como `cancelled` (**R11**).
- **CF-F07-F04 (Cross-Feature F04 → F07)**: Evento cancelado em `F07` sai imediatamente da vitrine (`F04`), exibe `cancelado`/`estornado` em "Meus ingressos" e impede compra (**R02, R05, R11**).
- **CF-F07-F05 (Cross-Feature F05 → F07)**: Evento cancelado em `F07` sai de `GET /api/partner/events`, retorna `404 event_not_available` em `POST .../purchases` e expõe `refunded`/`cancelled` em `GET /api/partner/tickets/:id` (**R02, R11**).
- **CF-F07-F06 (Cross-Feature F06 → F07)**: Check-in em evento cancelado (`F07`) retorna `Evento cancelado` (ou oculta entrada com a mensagem) e o painel (`F06`) passa a mostrar `Confirmados 0`, `Pendentes 0`, `Vagas disponíveis 0`, `Receita R$ 0,00` e `Estornados` igual aos ingressos estornados (**R05, R10, R11, R12**).

## 6. Fora de Escopo
- Deploy em nuvem ou qualquer ambiente além da execução local via Docker.
- Gateway de pagamento real, envio de e-mails ou notificações push/webhook.
- Aplicativo mobile e requisitos estéticos/visuais avançados de UI.
- Autocadastro de organizadores pela interface (apenas via seed).
- Compra de múltiplos ingressos em um mesmo pedido, mapa de assentos numerados, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real por WebSocket/SSE (recarregar a página é suficiente).
- Conversão multi-fuso complexa (usa-se `America/Sao_Paulo` de forma consistente).
