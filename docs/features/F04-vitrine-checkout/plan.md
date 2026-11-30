# Plan — F04: Vitrine Pública e Checkout do Participante

1. Criar helpers de formatação de rótulos de status (`pendente`, `confirmado`, `recusado`, `cancelado`, `estornado`) e moeda BRL (`R$ 100,00`).
2. Implementar `src/routes/vitrine.ts` com `GET /`, `GET /events/:id`, `POST /events/:id/buy` e `GET /my-tickets`.
3. Registrar router da vitrine em `src/app.ts` e links de navegação no `layout.ts`.
4. Escrever testes de integração cobrindo vitrine pública (rascunho fora, publicado dentro), compra assíncrona com `0001` (`pendente` -> `confirmado`), exibição de `Ingressos esgotados` e "Meus ingressos".
