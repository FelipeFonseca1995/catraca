# Contract — F04: Vitrine Pública e Checkout do Participante

## Pré-requisitos de Ambiente
- `F01-core-auth`, `F02-organizer-events` e `F03-reservation-gateway` integrados na `main`.

## Itens Verificáveis

### IT-F04-01 — Vitrine exibe apenas publicados e não cancelados (R02)
- **Ação**: Com evento `E_draft` em rascunho e `E_pub` publicado em `F02`, acessar `GET /` deslogado.
- **Efeito observável**: `E_pub` aparece com preço e vagas disponíveis; `E_draft` não aparece no HTML.

### IT-F04-02 — Compra do participante pela vitrine, rótulos e código em "Meus ingressos" (R06, R08, R09)
- **Ação**: Cadastrar novo participante (`POST /register`), comprar `E_pub` (`POST /events/:id/buy`) com cartão `4000000000000001`, consultar `GET /my-tickets` imediatamente e novamente após 5 segundos.
- **Efeito observável**: Resposta imediata em <1s mostra ingresso com rótulo `pendente` e código de 8 caracteres em "Meus ingressos"; após 5s, recarregar `/my-tickets` mostra rótulo `confirmado` com o mesmo código.

### IT-F04-03 — Esgotamento na vitrine e liberação após recusa (R05, R07, R08)
- **Ação**: Lotar um evento (vagas disponíveis = 0) com compra pendente usando cartão `4000000000000002` (ou `0004`); acessar `GET /` e tentar `POST /events/:id/buy` enquanto pendente; aguardar recusa do gateway e acessar `GET /` novamente.
- **Efeito observável**: Enquanto esgotado, a vitrine exibe `Ingressos esgotados` e a tentativa de compra retorna `409` com `Ingressos esgotados`; após recusa, a vaga é liberada na vitrine e o ingresso recusado aparece como `recusado` em `/my-tickets`.

### IT-F04-04 — Atualização de preço refletida na próxima compra da vitrine (R03)
- **Ação**: Organizador altera preço de `E_pub` de R$ 100,00 para R$ 150,00 em `F02`; participante compra novo ingresso em `F04`.
- **Efeito observável**: Vitrine passa a exibir R$ 150,00 e o novo ingresso é gravado com `unit_price_cents = 15000`, preservando o ingresso anterior em `10000`.

## Rastreabilidade PRD → Contrato
| Critério do PRD | Itens do Contrato |
|-----------------|-------------------|
| CA-F04-01 (R02) | IT-F04-01 |
| CA-F04-02 (R06, R08, R09) | IT-F04-02 |
| CA-F04-03 (R07) | IT-F04-03 |
| CF-F04-F01 (F01 → F04) | IT-F04-02 |
| CF-F04-F02 (F02 → F04, R02, R03) | IT-F04-01, IT-F04-04 |
| CF-F04-F03 (F03 → F04, R05, R06, R08) | IT-F04-02, IT-F04-03 |
