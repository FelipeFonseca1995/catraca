# Contract — F05: API de Parceiros

## Pré-requisitos de Ambiente
- `F01-core-auth`, `F02-organizer-events` e `F03-reservation-gateway` integrados na `main`.

## Itens Verificáveis

### IT-F05-01 — Autenticação `X-Api-Key` nas 3 rotas
- **Ação**: Chamar `GET /api/partner/events`, `POST /api/partner/events/x/purchases` e `GET /api/partner/tickets/x` sem `X-Api-Key` e com chave errada.
- **Efeito observável**: Todas retornam HTTP `401` com `{"error":"unauthorized"}`.

### IT-F05-02 — Listagem de eventos publicados vs rascunho (R02, R05)
- **Ação**: Criar evento `draft` e evento `published` (lotação 2, R$ 100,00) em `F02`, e chamar `GET /api/partner/events`.
- **Efeito observável**: HTTP `200` contendo apenas o evento publicado com `priceCents: 10000`, `availableSeats: 2` e sem o evento `draft`.

### IT-F05-03 — Ordem de erros na compra e consulta de ticket (R02, R06, R09)
- **Ação**: Testar `POST /api/partner/events/:id/purchases` com: (a) `cardNumber: "123"` ou e-mail inválido em evento inexistente/rascunho; (b) corpo válido em evento `draft` ou inexistente; (c) corpo válido em evento publicado com vaga; (d) `GET /api/partner/tickets/inexistente` e `GET /api/partner/tickets/<id-da-vitrine>`.
- **Efeito observável**: (a) `422 {"error":"invalid_request"}`; (b) `404 {"error":"event_not_available"}`; (c) `202` com `ticketId`, `code`, `status: "pending"`; (d) `404 {"error":"ticket_not_found"}` e `200` com `checkedIn` booleano inclusive para ingresso da vitrine.

### IT-F05-04 — Rajada concorrente de 30 compras e fluxo assíncrono `0004` -> `declined` (R05, R07, R08)
- **Ação**: (a) Comprar com cartão `0004` em evento com 1 vaga restante, tentar comprar novamente antes da resposta do gateway e consultar após a resposta do gateway; (b) em 2 eventos novos de lotação 5, disparar 30 `POST` simultâneos com cartão `0001`.
- **Efeito observável**: (a) Segunda compra imediata retorna `409 {"error":"sold_out"}`; após resposta do gateway, ticket fica `declined` e `availableSeats` volta a subir; (b) em ambas as rodadas, exatamente 5 respostas `202` e 25 respostas `409`.

## Rastreabilidade PRD → Contrato
| Critério do PRD | Itens do Contrato |
|-----------------|-------------------|
| CA-F05-01 (R02, R05) | IT-F05-02 |
| CA-F05-02 (R02, R06, R07) | IT-F05-03, IT-F05-04 |
| CA-F05-03 (R08, R09) | IT-F05-03, IT-F05-04 |
| CF-F05-F01 (F01 → F05) | IT-F05-01 |
| CF-F05-F02 (F02 → F05, R02) | IT-F05-02, IT-F05-03 |
| CF-F05-F03 (F03 → F05, R05, R07, R08) | IT-F05-04 |
