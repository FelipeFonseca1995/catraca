# Relatório de Avaliação Independente — F01 (`F01-core-auth`)

- **Feature**: `F01-core-auth` — Infraestrutura, Schema, Seed e Autenticação
- **Data da avaliação**: `2026-11-30`
- **Branch / Commit avaliado**: `feat/F01-core-auth` (`db876f6b80acebb21c33d16c9d6c56d569ab64f6`)
- **Ferramenta e modelo**: `Antigravity Subagent (Evaluator) / Gemini 4 Hydrogen`
- **Contrato de referência**: `docs/features/F01-core-auth/contract.md`
- **Veredito geral final**: **APROVADO**

---

## Veredito por Item do Contrato

| Item | Descrição | Veredito |
|------|-----------|----------|
| `IT-F01-01` | Subida limpa com um comando e seed idempotente | **APROVADO** |
| `IT-F01-02` | Derrubada limpa e nova subida sem erro | **APROVADO** |
| `IT-F01-03` | Login das contas da seed e cadastro de participante | **APROVADO** |
| `IT-F01-04` | Bloqueio da área de organizador para visitante e participante (R13) | **APROVADO** |
| `IT-F01-05` | Autenticação da API de Parceiros (`X-Api-Key`) | **APROVADO** |
| `IT-F01-06` | Gates automatizados passando | **APROVADO** |

---

## Evidências Literais por Item

### `IT-F01-01` — Subida limpa com um comando e seed idempotente
- **Veredito**: **APROVADO**
- **Comandos executados**:
  ```powershell
  npm run up
  node -e "fetch('http://localhost:3000/health').then(async r => console.log('HTTP', r.status, await r.text()))"
  docker compose exec -T db psql -U catraca -d catraca -c "\dt" -c "SELECT id, name, email, role FROM users ORDER BY email;"
  ```
- **Saídas observadas**:
  - `npm run up` encerrou com código `0`:
    ```text
    Container catraca-db-1  Healthy
    Container catraca-app-1  Healthy
    Catraca is up at http://localhost:3000
    ```
  - `GET http://localhost:3000/health`:
    ```text
    HTTP 200 {"status":"ok"}
    ```
  - Consulta PostgreSQL (`\dt` e `users`):
    ```text
              List of relations
     Schema |   Name   | Type  |  Owner  
    --------+----------+-------+---------
     public | events   | table | catraca
     public | sessions | table | catraca
     public | tickets  | table | catraca
     public | users    | table | catraca
    (4 rows)

          id       |       name        |           email            |    role     
    ---------------+-------------------+----------------------------+-------------
     usr_org_a     | Organizador A     | org-a@catraca.local        | organizer
     usr_org_b     | Organizador B     | org-b@catraca.local        | organizer
     usr_part_seed | Participante Seed | participante@catraca.local | participant
    (3 rows)
    ```

### `IT-F01-02` — Derrubada limpa e nova subida sem erro
- **Veredito**: **APROVADO**
- **Comandos executados**:
  ```powershell
  npm run down
  docker ps --filter "name=catraca"
  node -e "fetch('http://localhost:3000/health').then(r => console.log('UNEXPECTED', r.status)).catch(e => console.log('HEALTH_DOWN_ERR:', e.cause?.code || e.message))"
  npm run up
  node -e "fetch('http://localhost:3000/health').then(async r => console.log('HTTP', r.status, await r.text()))"
  docker compose exec -T db psql -U catraca -d catraca -c "SELECT count(*) AS total_users FROM users;" -c "SELECT id, email, role FROM users ORDER BY email;"
  ```
- **Saídas observadas**:
  - Após `npm run down` (código `0`):
    ```text
    Container catraca-app-1  Removed
    Container catraca-db-1  Removed
    Network catraca_default  Removed
    Catraca stopped.
    CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
    HEALTH_DOWN_ERR: ECONNREFUSED
    ```
  - Após o segundo `npm run up` (código `0`):
    ```text
    Container catraca-db-1  Healthy
    Container catraca-app-1  Healthy
    Catraca is up at http://localhost:3000
    HTTP 200 {"status":"ok"}
     total_users 
    -------------
               3
    (1 row)

          id       |           email            |    role     
    ---------------+----------------------------+-------------
     usr_org_a     | org-a@catraca.local        | organizer
     usr_org_b     | org-b@catraca.local        | organizer
     usr_part_seed | participante@catraca.local | participant
    (3 rows)
    ```
  - Seed idempotente confirmada sem duplicidades.

### `IT-F01-03` — Login das contas da seed e cadastro de participante
- **Veredito**: **APROVADO**
- **Ações executadas via HTTP (`fetch` contra `http://localhost:3000`) e verificação em banco**:
  1. `POST /login` com `org-a@catraca.local` / `OrganizadorA123!`, seguido de `GET /organizer`.
  2. `POST /login` com `org-b@catraca.local` / `OrganizadorB123!`, seguido de `GET /organizer`.
  3. `POST /login` com `participante@catraca.local` / `Participante123!`, seguido de `GET /`.
  4. `POST /register` com conta nova (`novo-eval@catraca.local` e `avaliador2@catraca.local`), seguido de `GET /` e checagem de `role` em `users`.
  5. `POST /register` com e-mail já cadastrado (`participante@catraca.local` e `avaliador2@catraca.local`).
  6. `POST /logout` com cookie `catraca_sid` ativo, seguido de `GET /` reutilizando o cookie antigo.
- **Respostas observadas**:
  ```text
  [LOGIN ORG-A] 303 Location: /organizer Cookie: catraca_sid=ses_86ac5ea7b2e4c778; Path=/; HttpOnly; SameSite=Lax
  [ORG-A] POST /login -> 303 Location=/organizer sid=OK | GET /organizer -> 200 nav="<a href="/organizer">Meus eventos (Organizador)</a> <span>Olá, Organizador A</span> <form method="POST" action="/logout" style="display:inline"><button type="submit">Sair</button></form>"

  [LOGIN ORG-B] 303 Location: /organizer Cookie: catraca_sid=ses_3033a09a4e9cffe2; Path=/; HttpOnly; SameSite=Lax
  [ORG-B] POST /login -> 303 Location=/organizer sid=OK | GET /organizer -> 200 nav="<a href="/organizer">Meus eventos (Organizador)</a> <span>Olá, Organizador B</span> <form method="POST" action="/logout" style="display:inline"><button type="submit">Sair</button></form>"

  [LOGIN PARTICIPANT] 303 Location: / Cookie: catraca_sid=ses_3567de09d26fa169; Path=/; HttpOnly; SameSite=Lax
  [PART-SEED] POST /login -> 303 Location=/ sid=OK | GET / -> 200 nav="<a href="/">Vitrine</a> <a href="/my-tickets">Meus ingressos</a> <span>Olá, Participante Seed</span> <form method="POST" action="/logout" style="display:inline"><button type="submit">Sair</button></form>"

  [REGISTER NEW] POST /register -> 303 Location=/ | GET / -> 200 nav="<a href="/">Vitrine</a> <a href="/my-tickets">Meus ingressos</a> <span>Olá, Avaliador Dois</span> <form method="POST" action="/logout" style="display:inline"><button type="submit">Sair</button></form>"
  [REGISTER DUP] POST /register -> 409 error="Já existe uma conta cadastrada com este e-mail."
  [LOGOUT] POST /logout -> 303 Location=/ | GET / (old sid) -> 200 nav="<a href="/">Vitrine</a> <a href="/login">Entrar</a> <a href="/register">Criar conta</a>"
  ```
  - Persistência confirmada no PostgreSQL (`role = participant` para conta cadastrada via `/register`):
    ```text
              id          |       name        |           email            |    role     
    ----------------------+-------------------+----------------------------+-------------
     usr_0ed69f74183dcbfc | Avaliador Novo    | novo-eval@catraca.local    | participant
    ```

### `IT-F01-04` — Bloqueio da área de organizador para visitante e participante (R13)
- **Veredito**: **APROVADO**
- **Ações executadas**:
  - `GET /organizer` sem cookie (visitante, `redirect: "manual"`).
  - `GET /organizer` com cookie de sessão do participante (`participante@catraca.local`).
- **Respostas observadas**:
  ```text
  [IT-F01-04 ANON] GET /organizer -> 303 Location=/login
  [IT-F01-04 PARTICIPANT] GET /organizer -> 403 body="Acesso restrito a organizadores."
  ```
  - Nenhum dado da área de organizador foi exposto em nenhum dos dois cenários.

### `IT-F01-05` — Autenticação da API de Parceiros (`X-Api-Key`)
- **Veredito**: **APROVADO**
- **Ações executadas**:
  - `GET /api/partner/ping` sem cabeçalho `X-Api-Key`.
  - `GET /api/partner/ping` com `X-Api-Key: invalida`.
  - `GET /api/partner/ping` com `X-Api-Key: catraca-partner-dev-key-2026` (checagem complementar positiva).
- **Respostas observadas**:
  ```text
  [PING NO KEY] 401 {"error":"unauthorized"}
  [PING BAD KEY] 401 {"error":"unauthorized"}
  [PING VALID KEY] 200 {"status":"ok"}
  ```

### `IT-F01-06` — Gates automatizados passando
- **Veredito**: **APROVADO**
- **Comando executado**:
  ```powershell
  npm run gates
  ```
- **Saída observada (código `0`)**:
  ```text
  CREATE DATABASE
  TAP version 13
  # Subtest: health endpoint returns ok
  ok 1 - health endpoint returns ok
    ---
    duration_ms: 512.61408
    type: 'test'
    ...
  # Subtest: seed accounts exist and can login; participant cannot access /organizer
  ok 2 - seed accounts exist and can login; participant cannot access /organizer
    ---
    duration_ms: 113.997298
    type: 'test'
    ...
  # Subtest: partner API key middleware rejects missing or wrong key with 401 unauthorized
  ok 3 - partner API key middleware rejects missing or wrong key with 401 unauthorized
    ---
    duration_ms: 13.811359
    type: 'test'
    ...
  1..3
  # tests 3
  # suites 0
  # pass 3
  # fail 0
  # cancelled 0
  # skipped 0
  # todo 0
  # duration_ms 830.32462
  ```

---

## Limpeza Pós-Avaliação
- Comando executado ao término da bateria: `npm run down` (código `0`), confirmando ausência de containers `catraca` ativos em `docker ps --filter "name=catraca"`.

---

## Tabela de Rastreabilidade PRD → Contrato Confirmada

| Critério do PRD | Itens do Contrato | Status |
|-----------------|-------------------|--------|
| `CA-F01-01` | `IT-F01-01`, `IT-F01-02`, `IT-F01-06` | **Confirmado (APROVADO)** |
| `CA-F01-02` | `IT-F01-01`, `IT-F01-03` | **Confirmado (APROVADO)** |
| `CA-F01-03` | `IT-F01-03` | **Confirmado (APROVADO)** |
| `CA-F01-04` (R13) | `IT-F01-04` | **Confirmado (APROVADO)** |
| `CA-F01-05` | `IT-F01-05` | **Confirmado (APROVADO)** |

---

## Veredito Geral Final

**APROVADO** — Todos os itens verificáveis do contrato (`IT-F01-01` a `IT-F01-06`) e critérios do PRD (`CA-F01-01` a `CA-F01-05`) foram verificados em execução real contra o commit `db876f6b80acebb21c33d16c9d6c56d569ab64f6` sem alterações no código da aplicação.
