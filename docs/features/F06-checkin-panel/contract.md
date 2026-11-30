# Contract — F06: Check-in e Painel do Evento

## Pré-requisitos de Ambiente
- `F01-core-auth`, `F02-organizer-events` e `F03-reservation-gateway` integrados na `main` (e testes integrados com ingressos de `F04`/`F05`).

## Itens Verificáveis

### IT-F06-01 — Ordem exata de mensagens no Check-in (R10)
- **Ação**: Na página `/organizer/events/:id` do Organizador A, submeter códigos: (1) inexistente `ZZZZZZZZ` ou código de evento do Organizador B; (2) ingresso `pending` ou `declined`; (3) ingresso `confirmed` pela primeira vez; (4) o mesmo ingresso `confirmed` uma segunda vez; (5) ingresso de evento marcado `cancelled`.
- **Efeito observável**: Mensagens exatas: (1) `Ingresso inválido para este evento`; (2) `Ingresso não confirmado`; (3) `Entrada liberada`; (4) `Ingresso já utilizado`; (5) `Evento cancelado`.

### IT-F06-02 — Painel com múltiplos preços, vitrine + API e check-in (R03, R05, R12)
- **Ação**: Em evento de lotação 3 com 2 ingressos confirmados a R$ 100,00 (1 vitrine, 1 API), alterar preço para R$ 150,00, vender mais 1 ingresso pela API (`0001`), confirmar e realizar 1 check-in; também ter 1 ingresso `declined`.
- **Efeito observável**: Painel exibe `Confirmados 3`, `Pendentes 0`, `Check-ins 1`, `Vagas disponíveis 0`, `Receita R$ 350,00`, `Estornados 0`. Consulta à API de parceiros para o ingresso validado retorna `checkedIn: true`.

### IT-F06-03 — Bloqueio de redução de lotação e isolamento R13
- **Ação**: Com 2 vagas ocupadas no painel, tentar reduzir lotação para 1; tentar acessar painel ou postar check-in como Organizador B ou participante.
- **Efeito observável**: Redução para 1 rejeitada; Organizador B e participante recebem `403`/`404` sem dados do evento ou alteração de check-in.

## Rastreabilidade PRD → Contrato
| Critério do PRD | Itens do Contrato |
|-----------------|-------------------|
| CA-F06-01 (R10) | IT-F06-01 |
| CA-F06-02 (R12) | IT-F06-02 |
| CF-F06-F01 (F01 → F06, R13) | IT-F06-03 |
| CF-F06-F02 (F02 → F06, R03, R12) | IT-F06-02, IT-F06-03 |
| CF-F06-F03 (F03 → F06, R09, R10, R12) | IT-F06-01, IT-F06-02 |
