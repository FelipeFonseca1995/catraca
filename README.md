# Catraca

MVP de venda de ingressos para eventos pequenos (shows em bar, workshops, meetups), construído em modo agente com **Spec-Driven Development (SDD)**, entregas em waves paralelas via Pull Requests e avaliação independente por feature.

---

## Como rodar

### Pré-requisitos
- **Git**
- **Docker** (com Docker Compose v2)
- **Node.js LTS** (v20+ / v22+)

> Todo o runtime de banco de dados (PostgreSQL 16) e aplicação (Node.js 22 + TypeScript) executa dentro de containers Docker. Os scripts do harness utilizam apenas módulos nativos do Node.js, funcionando diretamente a partir de um clone limpo sem necessidade de `npm install` prévio no host.

### Comandos
Execute na raiz do repositório:

- **Subir ambiente completo** (build da imagem, subida do PostgreSQL e app, execução automática das migrações e da seed idempotente):
  ```bash
  npm run up
  ```
- **Derrubar ambiente completo** (encerra e remove todos os containers e redes do projeto, liberando todas as portas):
  ```bash
  npm run down
  ```
- **Rodar gates** (verificação de tipos TypeScript `tsc --noEmit` + suíte completa de testes automatizados unitários, de integração e de concorrência contra PostgreSQL isolado):
  ```bash
  npm run gates
  ```

---

## Endereços

- **Produto Web (`$WEB`)**: `http://localhost:3000`
- **API de Parceiros (`$API`)**: `http://localhost:3000`
  - `GET http://localhost:3000/api/partner/events`
  - `POST http://localhost:3000/api/partner/events/{eventId}/purchases`
  - `GET http://localhost:3000/api/partner/tickets/{ticketId}`

---

## Credenciais (Seed e API de Parceiros)

A seed é executada automaticamente de forma idempotente na subida (`npm run up`) e cria as contas abaixo:

| Perfil | E-mail | Senha |
|--------|--------|-------|
| **Organizador A** | `org-a@catraca.local` | `OrganizadorA123!` |
| **Organizador B** | `org-b@catraca.local` | `OrganizadorB123!` |
| **Participante (seed)** | `participante@catraca.local` | `Participante123!` |

- **Chave de Parceiro (`X-Api-Key`)**: `catraca-partner-dev-key-2026`

Exemplo de chamada à API de Parceiros:
```bash
curl -s -H "X-Api-Key: catraca-partner-dev-key-2026" "http://localhost:3000/api/partner/events"
```

---

## Mapa dos Artefatos

### Documentação Geral e Harness
- **PRD**: [`docs/PRD.md`](./docs/PRD.md)
- **Estado do projeto**: [`state.json`](./state.json)
- **Porta de entrada dos agentes**: [`AGENTS.md`](./AGENTS.md) (e [`CLAUDE.md`](./CLAUDE.md) apontando para `AGENTS.md`)

### Features (Spec, Plano, Contrato e Relatórios de Avaliação)
| Wave | Feature | Spec | Plano | Contrato | Relatório Mais Recente |
|------|---------|------|-------|----------|------------------------|
| 1 | `F01-core-auth` | [`spec.md`](./docs/features/F01-core-auth/spec.md) | [`plan.md`](./docs/features/F01-core-auth/plan.md) | [`contract.md`](./docs/features/F01-core-auth/contract.md) | [`eval-01.md`](./docs/features/F01-core-auth/reports/eval-01.md) |
| 2 | `F02-organizer-events` | [`spec.md`](./docs/features/F02-organizer-events/spec.md) | [`plan.md`](./docs/features/F02-organizer-events/plan.md) | [`contract.md`](./docs/features/F02-organizer-events/contract.md) | [`eval-01.md`](./docs/features/F02-organizer-events/reports/eval-01.md) |
| 2 | `F03-reservation-gateway` | [`spec.md`](./docs/features/F03-reservation-gateway/spec.md) | [`plan.md`](./docs/features/F03-reservation-gateway/plan.md) | [`contract.md`](./docs/features/F03-reservation-gateway/contract.md) | [`eval-01.md`](./docs/features/F03-reservation-gateway/reports/eval-01.md) |
| 3 | `F04-vitrine-checkout` | [`spec.md`](./docs/features/F04-vitrine-checkout/spec.md) | [`plan.md`](./docs/features/F04-vitrine-checkout/plan.md) | [`contract.md`](./docs/features/F04-vitrine-checkout/contract.md) | [`eval-01.md`](./docs/features/F04-vitrine-checkout/reports/eval-01.md) |
| 3 | `F05-partner-api` | [`spec.md`](./docs/features/F05-partner-api/spec.md) | [`plan.md`](./docs/features/F05-partner-api/plan.md) | [`contract.md`](./docs/features/F05-partner-api/contract.md) | [`eval-01.md`](./docs/features/F05-partner-api/reports/eval-01.md) |
| 3 | `F06-checkin-panel` | [`spec.md`](./docs/features/F06-checkin-panel/spec.md) | [`plan.md`](./docs/features/F06-checkin-panel/plan.md) | [`contract.md`](./docs/features/F06-checkin-panel/contract.md) | [`eval-01.md`](./docs/features/F06-checkin-panel/reports/eval-01.md) |
| 4 | `F07-event-cancellation` | [`spec.md`](./docs/features/F07-event-cancellation/spec.md) | [`plan.md`](./docs/features/F07-event-cancellation/plan.md) | [`contract.md`](./docs/features/F07-event-cancellation/contract.md) | [`eval-01.md`](./docs/features/F07-event-cancellation/reports/eval-01.md) |

### Pull Requests por Wave (Entregas Paralelas)
- **Wave 1**:
  - PR #1 (`F01-core-auth`): https://github.com/FelipeFonseca1995/catraca/pull/1
- **Wave 2 (Paralela — worktrees `catraca-wt-f02` e `catraca-wt-f03` com commits simultâneos)**:
  - PR #2 (`F02-organizer-events`): https://github.com/FelipeFonseca1995/catraca/pull/2
  - PR #3 (`F03-reservation-gateway`): https://github.com/FelipeFonseca1995/catraca/pull/3
- **Wave 3 (Paralela — worktrees `catraca-wt-f04`, `catraca-wt-f05` e `catraca-wt-f06` com commits simultâneos)**:
  - PR #4 (`F04-vitrine-checkout`): https://github.com/FelipeFonseca1995/catraca/pull/4
  - PR #5 (`F05-partner-api`): https://github.com/FelipeFonseca1995/catraca/pull/5
  - PR #6 (`F06-checkin-panel`): https://github.com/FelipeFonseca1995/catraca/pull/6
- **Wave 4**:
  - PR #7 (`F07-event-cancellation`): https://github.com/FelipeFonseca1995/catraca/pull/7

---

## Decisões Arquiteturais

### 1. Stack e por quê
- **Node.js 22 LTS + TypeScript + Express + PostgreSQL 16 + HTML Server-Side Rendered (SSR) + Docker Compose**.
- **Por quê**: A máquina do avaliador possui apenas Docker, Git e Node.js LTS. Executar Node.js + PostgreSQL dentro do Docker Compose garante reprodutibilidade total entre Linux, macOS e Windows. O uso de HTML SSR com sessões em cookie `HttpOnly` no PostgreSQL elimina build de frontend complexo, garante que acessos não autorizados (como a regra **R13**) sejam bloqueados no servidor antes de renderizar qualquer dado e atende naturalmente ao fluxo de recarregamento de página.

### 2. Garantia da regra R07 sob concorrência
- Toda criação de ingresso — seja pela vitrine (`F04`) ou pela API de Parceiros (`F05`) — passa pelo serviço único transacional [`reserveTicket`](./src/services/tickets.ts).
- Dentro de uma transação PostgreSQL (`BEGIN ... COMMIT`), o motor adquire um **lock pessimista de linha** no evento alvo:
  ```sql
  SELECT id, status, capacity, price_cents FROM events WHERE id = $1 FOR UPDATE
  ```
- No isolamento *Read Committed* do PostgreSQL, todas as transações concorrentes para o mesmo `event_id` são serializadas nesse lock antes de contar os ingressos ativos (`status IN ('pending', 'confirmed')`) e inserir o novo ingresso `pending`.
- A mesma trava `FOR UPDATE` na linha de `events` também é adquirida ao reduzir lotação (`R03`) e ao cancelar o evento (`R11`), evitando qualquer condição de corrida entre compra, edição de lotação e cancelamento.
- O pool do PostgreSQL foi dimensionado (`max: 40`) para absorver rajadas de 30+ requisições simultâneas sem esgotamento de conexões.

### 3. Implementação da resposta assíncrona do gateway de pagamento
- Antes de abrir transação, o número do cartão é validado para exatamente 16 dígitos (`/^\d{16}$/`).
- `reserveTicket` grava o ingresso imediatamente com `status = 'pending'`, código único de 8 caracteres e o `unit_price_cents` vigente no momento da compra, e responde sem esperar o gateway (`202` na API / `303` para `/my-tickets` na vitrine).
- Em seguida, [`scheduleGatewayDecision`](./src/services/gateway.ts) agenda a decisão simulada pelo final do cartão (`0001` aprovado 2–5s, `0002` recusado 2–5s, `0003` aprovado 30–40s, `0004` recusado 30–40s, demais finais recusado 2–5s). No modo padrão (`GATEWAY_DELAY_SCALE=1`) os atrasos reais são preservados integralmente; nos testes automatizados usa-se `GATEWAY_DELAY_SCALE=0.02`.
- Quando o temporizador dispara, [`applyGatewayResult`](./src/services/gateway.ts) abre transação com `SELECT ... FOR UPDATE OF t, e` e **só atualiza `tickets.status`** se `ticket.status === 'pending' && event.status !== 'cancelled'`. Assim, respostas tardias (ex.: cartão `0003` após cancelamento) nunca sobrescrevem ingressos `cancelled` ou `refunded` (**R11**).

### 4. Isolamento entre implementador e avaliador
- Cada feature foi implementada em branch isolada (com *git worktrees* separados nas waves paralelas Wave 2 e Wave 3).
- Para cada feature, um **subagente avaliador independente com contexto vazio** (separado do agente implementador) recebeu apenas o `AGENTS.md` e o `contract.md` da respectiva feature, executou os comandos reais de subida/gates/HTTP/PostgreSQL e registrou o relatório imutável `eval-01.md` com data, commit avaliado, ferramenta, modelo e evidências literais antes do merge do PR.
- Após o commit, nenhum arquivo de relatório foi alterado (verificável por `git log --format="%h %ad" --date=iso -- docs/features/*/reports/*.md`).
