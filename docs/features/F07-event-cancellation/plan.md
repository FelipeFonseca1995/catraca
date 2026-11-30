# Plan — F07: Cancelamento Irreversível de Eventos

1. Implementar `cancelEvent(organizerId, eventId)` transacional em `src/services/events.ts`.
2. Adicionar rota `POST /organizer/events/:id/cancel` e bloqueio de UI/edição para eventos cancelados em `src/routes/organizer.ts`.
3. Revisar `applyGatewayResult` (`src/services/gateway.ts`), vitrine (`src/routes/vitrine.ts`), API de parceiros (`src/routes/partner.ts`) e check-in/painel (`src/services/checkin.ts`) para assegurar conformidade 100% no encontro das features.
4. Criar suíte de testes de integração completa simulando o cenário dos passos 12–14 (ingresso `0003` pendente + ingresso `0001` confirmado -> cancelar -> <10s viram `cancelled` e `refunded` -> após resposta tardia do gateway permanecem intactos -> check-in e painel corretos).
