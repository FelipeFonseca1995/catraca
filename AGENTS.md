# AGENTS.md — Catraca

Porta de entrada para agentes de implementação e avaliação no repositório **Catraca**.

## Endereços e Credenciais Padrão (Modo Simulado)
- **Web (`$WEB`)**: `http://localhost:3000`
- **API de Parceiros (`$API`)**: `http://localhost:3000`
- **Chave de Parceiro (`X-Api-Key`)**: `catraca-partner-dev-key-2026`
- **Organizador A**: `org-a@catraca.local` / `OrganizadorA123!`
- **Organizador B**: `org-b@catraca.local` / `OrganizadorB123!`
- **Participante (seed)**: `participante@catraca.local` / `Participante123!`

## Comandos do Harness (Executar na raiz do repositório)
- **Subir ambiente completo (com build, migrações e seed idempotente)**:
  `npm run up` (ou `docker compose up -d --build --wait`)
- **Derrubar ambiente completo (remove containers e redes, libera todas as portas)**:
  `npm run down` (ou `docker compose down --remove-orphans`)
- **Rodar gates (typecheck, testes unitários e testes de integração/concorrência)**:
  `npm run gates`

## Regras do Projeto
1. **Contrato e Rastreabilidade (SDD)**: Toda alteração deve respeitar `docs/PRD.md` e `docs/features/<feature-id>/{spec.md,plan.md,contract.md}`.
2. **Regras de Negócio (R01–R13)**:
   - Nunca reduzir lotação abaixo das vagas ocupadas (`pending + confirmed`).
   - Toda reserva de ingresso (vitrine ou API) deve adquirir lock `SELECT ... FOR UPDATE` na linha do evento em transação PostgreSQL (R07).
   - O preço do ingresso é gravado no momento da compra (`unit_price_cents`); alterações futuras de preço não afetam compras anteriores (R03, R12).
   - Cancelamento de evento (R11) é irreversível, converte `confirmed -> refunded` e `pending -> cancelled`, e respostas tardias do gateway nunca sobrescrevem status diferente de `pending`.
   - Isolamento estrito de organizador (R13): rotas de gestão só exibem/operam eventos cujo `organizer_id` pertence ao usuário autenticado.
3. **Gateway Simulado**: Modo padrão (`GATEWAY_DELAY_SCALE=1`) sem chaves externas. Finais `0001`/`0002` (2–5s), `0003`/`0004` (30–40s), outros (recusado 2–5s). Em testes automatizados (`gates`), usa-se `GATEWAY_DELAY_SCALE=0.02`.
4. **Avaliação Independente**:
   - Quem implementa uma feature **não** pode avaliá-la.
   - O avaliador executa em contexto limpo/separado contra `docs/features/<id>/contract.md`.
   - Cada avaliação gera um novo arquivo em `docs/features/<id>/reports/eval-XX.md` que **nunca é editado após ser commitado**.
   - Se houver reprovação, corrige-se o código e gera-se um novo relatório (`eval-02.md`, etc.).
5. **Estado do Projeto**: Manter `state.json` sincronizado com o status real e o caminho do relatório mais recente de cada feature.

## Mapa de Artefatos
- `docs/PRD.md` — PRD completo, grafo de dependências, waves, regras R01–R13 e critérios cross-feature.
- `docs/features/F01-core-auth/` — Spec, plano, contrato e relatórios de F01.
- `docs/features/F02-organizer-events/` — Spec, plano, contrato e relatórios de F02.
- `docs/features/F03-reservation-gateway/` — Spec, plano, contrato e relatórios de F03.
- `docs/features/F04-vitrine-checkout/` — Spec, plano, contrato e relatórios de F04.
- `docs/features/F05-partner-api/` — Spec, plano, contrato e relatórios de F05.
- `docs/features/F06-checkin-panel/` — Spec, plano, contrato e relatórios de F06.
- `docs/features/F07-event-cancellation/` — Spec, plano, contrato e relatórios de F07.
- `state.json` — Estado consolidado das features e caminho do último relatório de avaliação.
- `README.md` — Guia completo de execução, credenciais, mapa de artefatos, links dos PRs e decisões arquiteturais.
