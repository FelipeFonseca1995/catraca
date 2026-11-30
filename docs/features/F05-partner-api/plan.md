# Plan — F05: API de Parceiros

1. Implementar `src/routes/partner.ts` com as 3 rotas e validação estrita na ordem exigida (`401` -> `422` -> `404` -> `409`).
2. Montar `/api/partner` em `src/app.ts` garantindo JSON parsing e tratamento de JSON malformado retornando `422 invalid_request`.
3. Criar suíte de testes de integração cobrindo todas as rotas, ordens de erro, consulta de ticket da vitrine, liberação de vaga em `0004` e rajada de 30 compras simultâneas (2 rodadas) com `202` vs `409`.
