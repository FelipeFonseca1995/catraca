# Contract — F01: Infraestrutura, Schema, Seed e Autenticação

## Pré-requisitos de Ambiente
- Docker e Node.js LTS instalados.
- Clone limpo na branch alvo, sem containers prévios do projeto em execução.

## Itens Verificáveis

### IT-F01-01 — Subida limpa com um comando e seed idempotente
- **Comando**: `npm run up`
- **Efeito observável**: Comando termina com código 0; `GET http://localhost:3000/health` retorna HTTP `200` `{"status":"ok"}`. Tabelas `users`, `events`, `tickets`, `sessions` existem e `users` contém `org-a@catraca.local`, `org-b@catraca.local` e `participante@catraca.local`.

### IT-F01-02 — Derrubada limpa e nova subida sem erro
- **Comando**: `npm run down` seguido de `docker ps` e `curl -s http://localhost:3000/health`, depois `npm run up`.
- **Efeito observável**: Após `down`, nenhum container do projeto aparece em `docker ps` e a porta `3000` não responde. Após o segundo `up`, sobe com código 0 e a seed continua funcionando sem erro de duplicidade.

### IT-F01-03 — Login das contas da seed e cadastro de participante
- **Ação**: `POST /login` com Organizador A (`org-a@catraca.local`), Organizador B (`org-b@catraca.local`), Participante seed (`participante@catraca.local`), e cadastro novo em `POST /register` seguido de `POST /logout`.
- **Efeito observável**: Todos recebem cookie de sessão válido e acessam o estado autenticado compatível com seu perfil; `POST /register` rejeita e-mail duplicado e cria conta de papel `participant`.

### IT-F01-04 — Bloqueio da área de organizador para visitante e participante (R13)
- **Ação**: Acessar `GET /organizer` sem cookie e com cookie de participante.
- **Efeito observável**: Visitante é redirecionado para `/login` (ou `401`/`403`) e participante recebe `403` sem nenhum dado de organizador.

### IT-F01-05 — Autenticação da API de Parceiros (`X-Api-Key`)
- **Ação**: Chamar rota protegida por `requirePartnerApiKey` sem cabeçalho e com `X-Api-Key: invalida`.
- **Efeito observável**: Ambas retornam HTTP `401` e JSON exato `{"error":"unauthorized"}`.

### IT-F01-06 — Gates automatizados passando
- **Comando**: `npm run gates`
- **Efeito observável**: Encerra com código 0 após build TypeScript e testes automatizados.

## Rastreabilidade PRD → Contrato
| Critério do PRD | Itens do Contrato |
|-----------------|-------------------|
| CA-F01-01 | IT-F01-01, IT-F01-02, IT-F01-06 |
| CA-F01-02 | IT-F01-01, IT-F01-03 |
| CA-F01-03 | IT-F01-03 |
| CA-F01-04 (R13) | IT-F01-04 |
| CA-F01-05 | IT-F01-05 |
