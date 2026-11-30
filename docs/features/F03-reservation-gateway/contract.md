# Contract — F03: Motor de Reserva Atômica e Gateway Simulado

## Pré-requisitos de Ambiente
- `F01-core-auth` integrado na `main`, PostgreSQL disponível com schema criado.

## Itens Verificáveis

### IT-F03-01 — Reserva imediata como pending e validação de 16 dígitos (R05, R06, R09)
- **Ação**: Chamar `reserveTicket` com cartão inválido (`"123"`) e com cartão válido (`"4000000000000001"`).
- **Efeito observável**: Cartão `"123"` é rejeitado antes de inserir linha em `tickets`; cartão válido retorna em <500ms com `status: 'pending'`, código único de 8 caracteres, `unit_price_cents` igual ao preço atual do evento, e `getEventAvailability` reduz em 1 imediatamente.

### IT-F03-02 — Garantia de lotação sob concorrência extrema (R07)
- **Ação**: Em duas rodadas distintas com eventos novos de lotação 5, disparar 30 chamadas simultâneas a `reserveTicket`.
- **Efeito observável**: Em ambas as rodadas, exatamente 5 chamadas retornam sucesso (`pending`) e 25 retornam `SOLD_OUT`; `COUNT(*)` de ingressos ativos no banco é exatamente 5.

### IT-F03-03 — Comportamento assíncrono do gateway e liberação de vaga (R05, R08)
- **Ação**: Testar cartões finais `0001`, `0002`, `0003`, `0004` e `9999` verificando janela de tempo configurada (`GATEWAY_DELAY_SCALE=1` no spec de atrasos: 2–5s vs 30–40s) e efeito pós-decisão.
- **Efeito observável**: `0001` e `0003` passam a `confirmed`; `0002`, `0004` e `9999` passam a `declined` e liberam a vaga em `getEventAvailability`.

### IT-F03-04 — Imunidade a alterações futuras de preço e eventos cancelados (R03, R11, R12)
- **Ação**: Comprar ingresso quando `price_cents = 10000`, alterar `events.price_cents` para `15000` e comprar segundo ingresso; simular evento mudando para `cancelled` antes da resposta tardia do gateway.
- **Efeito observável**: Primeiro ingresso mantém `unit_price_cents = 10000` e segundo tem `15000`; resposta tardia do gateway não sobrescreve status diferente de `pending` nem altera ingresso de evento cancelado.

## Rastreabilidade PRD → Contrato
| Critério do PRD | Itens do Contrato |
|-----------------|-------------------|
| CA-F03-01 (R05, R06, R09) | IT-F03-01 |
| CA-F03-02 (R07) | IT-F03-02 |
| CA-F03-03 (R05, R08) | IT-F03-03 |
| CA-F03-04 (R03, R12) | IT-F03-04 |
| CF-F03-F01 (F01 → F03, R07) | IT-F03-02 |
