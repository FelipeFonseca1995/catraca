# Plan — F06: Check-in e Painel do Evento

1. Implementar `src/services/checkin.ts` com `performCheckIn` (ordem R10 estrita + lock transacional) e `getEventDashboard` (métricas R12).
2. Integrar rota `POST /organizer/events/:id/checkin` e renderização do painel e resultado de check-in em `src/routes/organizer.ts`.
3. Criar testes unitários e de integração cobrindo todos os 5 casos de R10, consolidação de vendas da vitrine + API no painel, cálculo de receita com alteração de preço e proteção R13.
