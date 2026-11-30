import test from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../db/pool';
import { runMigrations } from '../db/migrate';
import { runSeed } from '../db/seed';
import { generateId } from '../lib/security';
import {
  applyGatewayResult,
  clearPendingGatewayDecisions,
  resolveGatewayBehavior,
  waitForPendingGatewayDecisions,
} from '../services/gateway';
import {
  getEventAvailability,
  getTicketById,
  listTicketsByUser,
  reserveTicket,
  TicketError,
  validateCardNumber,
} from '../services/tickets';

const createdEventIds: string[] = [];

async function createTestEvent(opts?: {
  capacity?: number;
  priceCents?: number;
  status?: 'draft' | 'published' | 'cancelled';
  name?: string;
}): Promise<string> {
  const id = generateId('evt');
  const capacity = opts?.capacity ?? 10;
  const priceCents = opts?.priceCents ?? 10000;
  const status = opts?.status ?? 'published';
  const name = opts?.name ?? `Evento Teste ${id}`;

  await pool.query(
    `INSERT INTO events (id, organizer_id, name, starts_at, location, capacity, price_cents, status)
     VALUES ($1, 'usr_org_a', $2, NOW() + INTERVAL '7 days', 'Local Teste', $3, $4, $5)`,
    [id, name, capacity, priceCents, status]
  );

  createdEventIds.push(id);
  return id;
}

test.before(async () => {
  await runMigrations();
  await runSeed();
});

test.after(async () => {
  clearPendingGatewayDecisions();
  if (createdEventIds.length > 0) {
    await pool.query(`DELETE FROM tickets WHERE event_id = ANY($1::text[])`, [
      createdEventIds,
    ]);
    await pool.query(`DELETE FROM events WHERE id = ANY($1::text[])`, [
      createdEventIds,
    ]);
  }
  await pool.end();
});

test('IT-F03-01: rejects invalid card numbers before inserting ticket and reserves pending immediately', async () => {
  assert.equal(validateCardNumber('4000000000000001'), true);
  assert.equal(validateCardNumber('123'), false);
  assert.equal(validateCardNumber('400000000000000a'), false);
  assert.equal(validateCardNumber('40000000000000012'), false);
  assert.equal(validateCardNumber(''), false);

  const eventId = await createTestEvent({ capacity: 5, priceCents: 12500 });

  for (const badCard of ['123', '400000000000000a', '40000000000000012', '']) {
    await assert.rejects(
      () =>
        reserveTicket({
          eventId,
          userId: 'usr_part_seed',
          buyerEmail: 'participante@catraca.local',
          channel: 'vitrine',
          cardNumber: badCard,
        }),
      (err: unknown) => err instanceof TicketError && err.code === 'INVALID_CARD'
    );
  }

  const countBefore = await pool.query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM tickets WHERE event_id = $1`,
    [eventId]
  );
  assert.equal(countBefore.rows[0].cnt, 0);

  const draftEventId = await createTestEvent({ status: 'draft' });
  await assert.rejects(
    () =>
      reserveTicket({
        eventId: draftEventId,
        userId: 'usr_part_seed',
        buyerEmail: 'participante@catraca.local',
        channel: 'vitrine',
        cardNumber: '4000000000000001',
      }),
    (err: unknown) =>
      err instanceof TicketError && err.code === 'EVENT_NOT_AVAILABLE'
  );

  await assert.rejects(
    () =>
      reserveTicket({
        eventId: 'evt_inexistente',
        userId: null,
        buyerEmail: 'parceiro@catraca.local',
        channel: 'partner',
        cardNumber: '4000000000000001',
      }),
    (err: unknown) =>
      err instanceof TicketError && err.code === 'EVENT_NOT_AVAILABLE'
  );

  const startMs = Date.now();
  const ticket = await reserveTicket({
    eventId,
    userId: 'usr_part_seed',
    buyerEmail: 'participante@catraca.local',
    channel: 'vitrine',
    cardNumber: '4000000000000001',
  });
  const elapsedMs = Date.now() - startMs;

  assert.ok(elapsedMs < 500, `reserveTicket took ${elapsedMs}ms (>= 500ms)`);
  assert.equal(ticket.status, 'pending');
  assert.equal(ticket.eventId, eventId);
  assert.equal(ticket.unitPriceCents, 12500);
  assert.equal(ticket.cardLast4, '0001');
  assert.match(ticket.code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);

  const avail = await getEventAvailability(eventId);
  assert.deepEqual(avail, {
    capacity: 5,
    occupiedSeats: 1,
    availableSeats: 4,
  });

  const fetched = await getTicketById(ticket.id);
  assert.ok(fetched);
  assert.equal(fetched.id, ticket.id);
  assert.equal(fetched.code, ticket.code);

  const userTickets = await listTicketsByUser('usr_part_seed');
  assert.ok(userTickets.some((t) => t.id === ticket.id));

  await waitForPendingGatewayDecisions();
});

test('IT-F03-02: real concurrency enforces capacity 5 across 2 rounds of 30 parallel reserveTicket calls', async () => {
  for (let round = 1; round <= 2; round++) {
    const eventId = await createTestEvent({
      capacity: 5,
      priceCents: 8000,
      name: `Concorrência Rodada ${round}`,
    });

    const requests = Array.from({ length: 30 }, (_, idx) =>
      reserveTicket({
        eventId,
        userId: idx % 2 === 0 ? 'usr_part_seed' : null,
        buyerEmail: `buyer-${round}-${idx}@catraca.local`,
        channel: idx % 2 === 0 ? 'vitrine' : 'partner',
        cardNumber: '4000000000000003',
      })
    );

    const results = await Promise.allSettled(requests);

    const successes = results.filter(
      (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof reserveTicket>>> =>
        r.status === 'fulfilled'
    );
    const failures = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected'
    );

    assert.equal(
      successes.length,
      5,
      `Round ${round}: expected 5 successes, got ${successes.length}`
    );
    assert.equal(
      failures.length,
      25,
      `Round ${round}: expected 25 failures, got ${failures.length}`
    );

    for (const fail of failures) {
      assert.ok(
        fail.reason instanceof TicketError && fail.reason.code === 'SOLD_OUT',
        `Expected SOLD_OUT error, got ${String(fail.reason)}`
      );
    }

    const uniqueIds = new Set(successes.map((s) => s.value.id));
    const uniqueCodes = new Set(successes.map((s) => s.value.code));
    assert.equal(uniqueIds.size, 5);
    assert.equal(uniqueCodes.size, 5);

    const dbCount = await pool.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM tickets
       WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
      [eventId]
    );
    assert.equal(dbCount.rows[0].cnt, 5);

    const avail = await getEventAvailability(eventId);
    assert.deepEqual(avail, {
      capacity: 5,
      occupiedSeats: 5,
      availableSeats: 0,
    });
  }

  clearPendingGatewayDecisions();
});

test('IT-F03-03: resolveGatewayBehavior delay windows (scale=1) and async gateway status + seat release', async () => {
  const prevScale = process.env.GATEWAY_DELAY_SCALE;
  try {
    process.env.GATEWAY_DELAY_SCALE = '1';

    for (let i = 0; i < 10; i++) {
      const b1 = resolveGatewayBehavior('4000000000000001');
      assert.equal(b1.status, 'confirmed');
      assert.ok(b1.delayMs >= 2000 && b1.delayMs <= 5000);

      const b2 = resolveGatewayBehavior('4000000000000002');
      assert.equal(b2.status, 'declined');
      assert.ok(b2.delayMs >= 2000 && b2.delayMs <= 5000);

      const b3 = resolveGatewayBehavior('4000000000000003');
      assert.equal(b3.status, 'confirmed');
      assert.ok(b3.delayMs >= 30000 && b3.delayMs <= 40000);

      const b4 = resolveGatewayBehavior('4000000000000004');
      assert.equal(b4.status, 'declined');
      assert.ok(b4.delayMs >= 30000 && b4.delayMs <= 40000);

      const bOther = resolveGatewayBehavior('4000000000009999');
      assert.equal(bOther.status, 'declined');
      assert.ok(bOther.delayMs >= 2000 && bOther.delayMs <= 5000);
    }
  } finally {
    if (prevScale === undefined) {
      delete process.env.GATEWAY_DELAY_SCALE;
    } else {
      process.env.GATEWAY_DELAY_SCALE = prevScale;
    }
  }

  const eventId = await createTestEvent({ capacity: 5, priceCents: 5000 });
  const cards = [
    '4000000000000001',
    '4000000000000002',
    '4000000000000003',
    '4000000000000004',
    '4000000000009999',
  ];

  const reserved = await Promise.all(
    cards.map((cardNumber, i) =>
      reserveTicket({
        eventId,
        userId: 'usr_part_seed',
        buyerEmail: `gw-${i}@catraca.local`,
        channel: 'vitrine',
        cardNumber,
      })
    )
  );

  const availBefore = await getEventAvailability(eventId);
  assert.deepEqual(availBefore, {
    capacity: 5,
    occupiedSeats: 5,
    availableSeats: 0,
  });

  await waitForPendingGatewayDecisions();

  const expectedStatuses = [
    'confirmed',
    'declined',
    'confirmed',
    'declined',
    'declined',
  ];

  for (let i = 0; i < reserved.length; i++) {
    const updated = await getTicketById(reserved[i].id);
    assert.ok(updated);
    assert.equal(
      updated.status,
      expectedStatuses[i],
      `Card ${cards[i]} expected ${expectedStatuses[i]}, got ${updated.status}`
    );
  }

  const availAfter = await getEventAvailability(eventId);
  assert.deepEqual(availAfter, {
    capacity: 5,
    occupiedSeats: 2,
    availableSeats: 3,
  });

  // Released seats allow new reservation
  const extraTicket = await reserveTicket({
    eventId,
    userId: null,
    buyerEmail: 'extra@catraca.local',
    channel: 'partner',
    cardNumber: '4000000000000001',
  });
  assert.equal(extraTicket.status, 'pending');
  await waitForPendingGatewayDecisions();
});

test('IT-F03-04: preserves unit_price_cents after price change and guards against cancelled events / non-pending status', async () => {
  const eventId = await createTestEvent({ capacity: 5, priceCents: 10000 });

  const ticket1 = await reserveTicket({
    eventId,
    userId: 'usr_part_seed',
    buyerEmail: 'p1@catraca.local',
    channel: 'vitrine',
    cardNumber: '4000000000000001',
  });
  assert.equal(ticket1.unitPriceCents, 10000);

  await pool.query(
    `UPDATE events SET price_cents = 15000, updated_at = NOW() WHERE id = $1`,
    [eventId]
  );

  const ticket2 = await reserveTicket({
    eventId,
    userId: 'usr_part_seed',
    buyerEmail: 'p2@catraca.local',
    channel: 'vitrine',
    cardNumber: '4000000000000001',
  });
  assert.equal(ticket2.unitPriceCents, 15000);

  await waitForPendingGatewayDecisions();

  const t1After = await getTicketById(ticket1.id);
  const t2After = await getTicketById(ticket2.id);
  assert.equal(t1After?.status, 'confirmed');
  assert.equal(t1After?.unitPriceCents, 10000);
  assert.equal(t2After?.status, 'confirmed');
  assert.equal(t2After?.unitPriceCents, 15000);

  // Guard: late gateway callback never overwrites non-pending status (R11)
  const overwriteAttempt = await applyGatewayResult(ticket1.id, 'declined');
  assert.equal(overwriteAttempt, false);
  const t1StillConfirmed = await getTicketById(ticket1.id);
  assert.equal(t1StillConfirmed?.status, 'confirmed');

  // Guard: slow card 0003 on event that gets cancelled before callback arrives (R11)
  const slowEventId = await createTestEvent({ capacity: 5, priceCents: 10000 });
  const slowTicket = await reserveTicket({
    eventId: slowEventId,
    userId: 'usr_part_seed',
    buyerEmail: 'slow@catraca.local',
    channel: 'vitrine',
    cardNumber: '4000000000000003',
  });

  // Also create a pending ticket whose status stays 'pending' in DB while event becomes 'cancelled'
  const directPendingRes = await reserveTicket({
    eventId: slowEventId,
    userId: 'usr_part_seed',
    buyerEmail: 'slow2@catraca.local',
    channel: 'vitrine',
    cardNumber: '4000000000000003',
  });

  // Simulate event cancellation (F07 transitions pending -> cancelled for slowTicket, and test event cancelled guard for directPendingRes)
  await pool.query(
    `UPDATE events SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
    [slowEventId]
  );
  await pool.query(
    `UPDATE tickets SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
    [slowTicket.id]
  );

  const availCancelled = await getEventAvailability(slowEventId);
  assert.equal(availCancelled.availableSeats, 0);

  await waitForPendingGatewayDecisions();

  const slowAfter = await getTicketById(slowTicket.id);
  assert.equal(slowAfter?.status, 'cancelled');

  const directAfter = await getTicketById(directPendingRes.id);
  assert.equal(directAfter?.status, 'pending');
});
