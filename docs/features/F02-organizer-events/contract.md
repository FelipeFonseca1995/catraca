# Contract — F02: Gestão de Eventos do Organizador

## Pré-requisitos de Ambiente
- `F01-core-auth` integrado na `main`, ambiente subido via `npm run up` com seed carregada.

## Itens Verificáveis

### IT-F02-01 — Criação em rascunho e validação de data futura (R01, R02)
- **Ação**: Autenticado como Organizador A (`org-a@catraca.local`), criar evento com data futura (`capacity=2`, `price=100,00`) e tentar criar outro com data de ontem.
- **Efeito observável**: Evento futuro é criado com `status = 'draft'` e URL `/organizer/events/<id>`; evento com data no passado é rejeitado com HTTP `400`/`422` e mensagem de erro sem persistir no banco.

### IT-F02-02 — Publicação explícita e página de gestão própria (R02, R04)
- **Ação**: Acessar `/organizer/events/<id>` e acionar publicação (`POST /organizer/events/<id>/publish`).
- **Efeito observável**: Status passa de `draft` para `published` e o evento passa a constar em `listPublishedEvents()`.

### IT-F02-03 — Guarda de redução de lotação e alteração de preço (R03, R05)
- **Ação**: Com 2 ingressos `pending`/`confirmed` vinculados ao evento no DB, tentar editar lotação para `1`; depois editar preço para `150,00` e lotação para `3`.
- **Efeito observável**: Redução para `1` é rejeitada com erro e lotação permanece inalterada; alteração para preço `150,00` e lotação `3` é aceita sem alterar `unit_price_cents` dos ingressos já existentes.

### IT-F02-04 — Isolamento estrito de organizador e perfil (R13)
- **Ação**: Autenticado como Organizador B (`org-b@catraca.local`), acessar `GET /organizer` e `GET /organizer/events/<id-de-A>`, além de tentar `POST /organizer/events/<id-de-A>/edit`; repetir com participante e visitante.
- **Efeito observável**: Lista de B não mostra o evento de A; acesso direto ao endereço de A retorna `403`/`404` (ou redirect para visitante) sem vazar nome, valores, lotação ou ingressos do evento de A no corpo HTML.

## Rastreabilidade PRD → Contrato
| Critério do PRD | Itens do Contrato |
|-----------------|-------------------|
| CA-F02-01 (R01) | IT-F02-01 |
| CA-F02-02 (R02) | IT-F02-01, IT-F02-02 |
| CA-F02-03 (R04) | IT-F02-01, IT-F02-02 |
| CA-F02-04 (R03, R05) | IT-F02-03 |
| CA-F02-05 (R13) | IT-F02-04 |
| CF-F02-F01 (F01 → F02, R13) | IT-F02-04 |
