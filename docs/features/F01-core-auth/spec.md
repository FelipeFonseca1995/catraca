# Spec — F01: Infraestrutura, Schema, Seed e Autenticação

## Decisões Técnicas
- **Stack**: Node.js 22 LTS + TypeScript + Express 5 + `pg` (PostgreSQL 16) + Docker Compose.
- **Execução em container**: Tanto `app` (Express/TS compilado) quanto `db` (PostgreSQL 16) rodam dentro do `docker-compose.yml`. Apenas a porta `3000` (`$WEB` e `$API`) é exposta no host, evitando conflito com instâncias PostgreSQL locais na porta `5432`.
- **Migrações e Seed**: Executadas automaticamente no startup do container `app` antes de abrir a porta `3000` (após o `healthcheck` do `db` estar saudável). O `seed.ts` usa `INSERT ... ON CONFLICT (email) DO UPDATE` para ser 100% idempotente.
- **Schema inicial** (cobrindo todas as tabelas fundamentais para permitir paralelização limpa na Wave 2):
  - `users`: `id TEXT PRIMARY KEY`, `name TEXT NOT NULL`, `email TEXT UNIQUE NOT NULL`, `password_hash TEXT NOT NULL`, `role TEXT NOT NULL CHECK (role IN ('participant', 'organizer'))`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `sessions`: `id TEXT PRIMARY KEY`, `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `expires_at TIMESTAMPTZ NOT NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `events`: `id TEXT PRIMARY KEY`, `organizer_id TEXT NOT NULL REFERENCES users(id)`, `name TEXT NOT NULL`, `starts_at TIMESTAMPTZ NOT NULL`, `location TEXT NOT NULL`, `capacity INTEGER NOT NULL CHECK (capacity >= 1)`, `price_cents INTEGER NOT NULL CHECK (price_cents > 0)`, `status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'cancelled'))`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `tickets`: `id TEXT PRIMARY KEY`, `code TEXT UNIQUE NOT NULL`, `event_id TEXT NOT NULL REFERENCES events(id)`, `user_id TEXT REFERENCES users(id)`, `buyer_email TEXT NOT NULL`, `channel TEXT NOT NULL CHECK (channel IN ('vitrine', 'partner'))`, `status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded'))`, `unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents > 0)`, `checked_in BOOLEAN NOT NULL DEFAULT FALSE`, `checked_in_at TIMESTAMPTZ`, `card_last4 TEXT NOT NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- **Autenticação Web**: Senhas com `crypto.scryptSync` + salt aleatório; sessão em cookie `HttpOnly` (`catraca_sid`) armazenado na tabela `sessions`.
- **Autenticação API de Parceiros**: Cabeçalho `X-Api-Key` comparado com `PARTNER_API_KEY` (padrão `catraca-partner-dev-key-2026`). Ausência ou valor incorreto retorna `401` `{"error":"unauthorized"}`.
- **Harness**:
  - `npm run up` -> `node scripts/up.mjs` (`docker compose up -d --build --wait`)
  - `npm run down` -> `node scripts/down.mjs` (`docker compose down --remove-orphans`)
  - `npm run gates` -> `node scripts/gates.mjs` (build TS + suíte de testes automatizados contra PostgreSQL de teste em Docker).
