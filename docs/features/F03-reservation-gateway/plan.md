# Plan — F03: Motor de Reserva Atômica e Gateway Simulado

1. Implementar `src/services/gateway.ts` com mapeamento de finais de cartão, delays escaláveis (`GATEWAY_DELAY_SCALE=1` por padrão) e `applyGatewayResult` com lock e guarda contra eventos cancelados.
2. Implementar `src/services/tickets.ts` com `validateCardNumber`, `reserveTicket` (`SELECT ... FOR UPDATE`), `getEventAvailability`, `getTicketById` e `listTicketsByUser`.
3. Ajustar `src/db/pool.ts` (`max: 40`) se necessário para rajadas simultâneas.
4. Criar testes unitários e de integração/concorrência provando R05, R06, R07 (30 compras simultâneas x 2 rodadas em lotação 5 -> 5 reservas e 25 `SOLD_OUT`), R08 e preservação de `unit_price_cents`.
