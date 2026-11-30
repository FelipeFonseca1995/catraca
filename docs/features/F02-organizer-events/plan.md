# Plan — F02: Gestão de Eventos do Organizador

1. Implementar `src/services/events.ts` com validação de data futura, conversão de preço em reais para centavos, criação em `draft`, publicação, verificação de posse e guarda transacional de redução de lotação.
2. Implementar `src/routes/organizer.ts` com páginas HTML e handlers POST para listar, criar, visualizar gestão (`/organizer/events/:id`), editar e publicar eventos.
3. Registrar router de organizador em `src/app.ts`.
4. Escrever testes unitários e de integração cobrindo R01, R02, R03, R04, R05 e R13 (isolamento entre Organizador A e B).
