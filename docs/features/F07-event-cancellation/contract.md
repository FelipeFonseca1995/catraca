# Contract — F07: Cancelamento Irreversível de Eventos

## Pré-requisitos de Ambiente
- `F01` a `F06` integradas na `main`, ambiente subido via `npm run up`.

## Itens Verificáveis

### IT-F07-01 — Cancelamento irreversível e bloqueio de edição/republicação (R11, R13)
- **Ação**: Organizador A cancela evento publicado `E3` via `POST /organizer/events/:id/cancel`; tenta editar ou republicar `E3`; Organizador B tenta cancelar evento de A.
- **Efeito observável**: `E3` passa a `cancelled`, UI não permite editar nem republicar e `POST /edit` / `POST /publish` são rejeitados; Organizador B recebe `403`/`404` sem cancelar evento de A.

### IT-F07-02 — Conversão em <10s e imunidade a resposta tardia do gateway (R11)
- **Ação**: Em evento `E3` (lotação 5, R$ 50,00), comprar `T5` com cartão `0003` (30–40s) e `T6` com cartão `0001` (2–5s); aguardar `T6` confirmar; cancelar `E3` antes de completar 30s da compra de `T5`; consultar `T5` e `T6` em até 10s e novamente após 45s da compra de `T5`.
- **Efeito observável**: Em até 10s do cancelamento, `T6` está `refunded` e `T5` está `cancelled`; passados 45s (após gateway `0003` aprovar), `T5` continua `cancelled` e `T6` continua `refunded`.

### IT-F07-03 — Efeitos integrados em Vitrine, API de Parceiros, Check-in e Painel (R02, R05, R10, R11, R12)
- **Ação**: Após cancelar `E3`, verificar: (a) vitrine `/` e `/my-tickets`; (b) `GET /api/partner/events` e `POST /api/partner/events/$E3/purchases`; (c) check-in com código de `T6`; (d) painel de `E3` em `/organizer/events/$E3`.
- **Efeito observável**: (a) `E3` fora da vitrine e rótulos `cancelado`/`estornado` em "Meus ingressos"; (b) `E3` fora de `/api/partner/events` e compra retorna `404 {"error":"event_not_available"}`; (c) check-in exibe `Evento cancelado`; (d) painel exibe `Confirmados 0`, `Pendentes 0`, `Check-ins 0`, `Vagas disponíveis 0`, `Receita R$ 0,00`, `Estornados 1`.

## Rastreabilidade PRD → Contrato
| Critério do PRD | Itens do Contrato |
|-----------------|-------------------|
| CA-F07-01 (R11) | IT-F07-01 |
| CA-F07-02 (R11) | IT-F07-02 |
| CF-F07-F01 (F01 → F07, R13) | IT-F07-01 |
| CF-F07-F02 (F02 → F07, R11) | IT-F07-01 |
| CF-F07-F03 (F03 → F07, R11) | IT-F07-02 |
| CF-F07-F04 (F04 → F07, R02, R05, R11) | IT-F07-03 |
| CF-F07-F05 (F05 → F07, R02, R11) | IT-F07-03 |
| CF-F07-F06 (F06 → F07, R05, R10, R11, R12) | IT-F07-03 |
