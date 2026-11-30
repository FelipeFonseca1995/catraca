# Plan — F01: Infraestrutura, Schema, Seed e Autenticação

1. Criar `package.json`, `tsconfig.json`, `Dockerfile` e `docker-compose.yml` com serviços `db` (postgres:16) e `app` (porta 3000) e endpoint `/health`.
2. Implementar `src/config.ts`, `src/db/pool.ts`, `src/db/migrations/001_init.sql`, `src/db/migrate.ts` e `src/db/seed.ts`.
3. Implementar `src/middleware/auth.ts` (`attachCurrentUser`, `requireParticipant`, `requireOrganizer`) e `src/middleware/partnerAuth.ts` (`requirePartnerApiKey`).
4. Implementar `src/routes/auth.ts` (`/register`, `/login`, `/logout`) e `src/views/layout.ts` com UI mínima de cadastro, login e cabeçalho de sessão.
5. Implementar `scripts/up.mjs`, `scripts/down.mjs`, `scripts/gates.mjs` e testes unitários/integração para F01.
6. Subir ambiente, rodar `npm run gates`, testar derrubar e subir novamente validando idempotência da seed.
